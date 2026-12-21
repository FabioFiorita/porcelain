import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  folderHashes,
  readRecord,
  recordFile,
  shadcnApp,
  shadcnFolder,
  shadcnMessage,
  writeRecord,
} from '../architecture/shadcn-generated.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const app = join(root, shadcnApp);
const componentName = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { overwrite: { type: 'boolean', default: false } },
});
if (positionals.length === 0)
  throw new Error(
    'Use pnpm shadcn:add <component...> [--overwrite], because the command needs at least one shadcn component to add.',
  );
for (const component of positionals)
  if (!componentName.test(component))
    throw new Error(
      `${component} isn't a shadcn component name like button or dropdown-menu, because pnpm shadcn:add records only files from the shadcn registry. ${shadcnMessage}`,
    );
const before = folderHashes(app);
execFileSync(
  'pnpm',
  [
    'exec',
    'shadcn',
    'add',
    ...positionals,
    '--yes',
    ...(values.overwrite ? ['--overwrite'] : []),
  ],
  { cwd: app, stdio: ['ignore', 'inherit', 'inherit'] },
);
const written = [...folderHashes(app)]
  .filter(([name, hash]) => hash !== undefined && before.get(name) !== hash)
  .map(([name]) => name);
if (written.length > 0)
  execFileSync(
    join(root, 'node_modules/.bin/vp'),
    [
      'fmt',
      '--config',
      'vite.config.ts',
      ...written.map((name) => join(shadcnApp, shadcnFolder, name)),
    ],
    { cwd: root, stdio: 'inherit' },
  );
const record = readRecord(app);
if (typeof record === 'string') throw new Error(record);
const after = folderHashes(app);
writeRecord(app, {
  ...record,
  ...Object.fromEntries(written.map((name) => [name, after.get(name) ?? ''])),
});
process.stdout.write(
  written.length > 0
    ? `Recorded what the shadcn CLI wrote in ${shadcnApp}/${recordFile}: ${written.join(', ')}.\n`
    : 'The shadcn CLI changed no file, so the record stays as it was.\n',
);
