import { Result, Schema } from 'effect';
import { createHash } from 'node:crypto';
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

export const shadcnApp = 'apps/web';
export const shadcnFolder = 'src/components/ui/shadcn';
export const recordFile = 'shadcn.lock.json';
const shadcnAlias = '@/components/ui/shadcn';
const generatedFile = /^[a-z0-9-]+\.tsx?$/;

export const shadcnMessage = `${shadcnApp}/${shadcnFolder} holds only files the shadcn CLI wrote, formatted by the repository formatter, because lint exempts that folder from the rules shadcn's output breaks and the React Compiler skips it, so code written by hand there goes unchecked. Put Porcelain's own primitives and wrappers beside it in ${shadcnApp}/src/components/ui/. To add a shadcn component or take its latest version, run pnpm shadcn:add <component> [--overwrite], which runs the shadcn CLI in ${shadcnApp}, formats what it wrote and records each file's hash in ${shadcnApp}/${recordFile}.`;

const recordSchema = Schema.fromJsonString(
  Schema.Record(
    Schema.String,
    Schema.String.check(
      Schema.isPattern(/^[0-9a-f]{64}$/, {
        expected: 'a sha256 hex digest',
      }),
    ),
  ),
);
type ShadcnRecord = typeof recordSchema.Type;

const componentsSchema = Schema.fromJsonString(
  Schema.Struct({
    aliases: Schema.Struct({ ui: Schema.String, hooks: Schema.String }),
  }),
);

function hashOf(source: string | Buffer) {
  return createHash('sha256').update(source).digest('hex');
}

export function readRecord(app: string): ShadcnRecord | string {
  const path = join(app, recordFile);
  if (!existsSync(path)) return {};
  const record = Schema.decodeUnknownResult(recordSchema)(
    readFileSync(path, 'utf8'),
  );
  return Result.isSuccess(record)
    ? record.success
    : `${shadcnApp}/${recordFile} maps each generated file name to its sha256, because the check compares every file with what the shadcn CLI wrote: ${record.failure.message}`;
}

export function writeRecord(app: string, record: ShadcnRecord) {
  const sorted = Object.fromEntries(
    Object.entries(record).toSorted(([a], [b]) => a.localeCompare(b)),
  );
  writeFileSync(join(app, recordFile), `${JSON.stringify(sorted, null, 2)}\n`);
}

export function folderHashes(app: string) {
  const folder = join(app, shadcnFolder);
  if (!existsSync(folder)) return new Map<string, string | undefined>();
  return new Map(
    readdirSync(folder)
      .toSorted()
      .map((name) => {
        const path = join(folder, name);
        return [
          name,
          statSync(path).isFile() ? hashOf(readFileSync(path)) : undefined,
        ] as const;
      }),
  );
}

function aliasProblems(app: string): string[] {
  const path = join(app, 'components.json');
  if (!existsSync(path)) return [];
  const components = Schema.decodeUnknownResult(componentsSchema)(
    readFileSync(path, 'utf8'),
  );
  if (!Result.isSuccess(components))
    return [
      `${shadcnApp}/components.json names aliases.ui and aliases.hooks, because they decide where the shadcn CLI writes: ${components.failure.message}`,
    ];
  const { ui, hooks } = components.success.aliases;
  return ui === shadcnAlias && hooks === shadcnAlias
    ? []
    : [
        `${shadcnApp}/components.json sets aliases.ui and aliases.hooks to ${shadcnAlias}, because every file the shadcn CLI writes must land in the folder its record checks.`,
      ];
}

export function shadcnProblems(root: string): string[] {
  const app = join(root, shadcnApp);
  const record = readRecord(app);
  if (typeof record === 'string') return [record];
  const files = folderHashes(app);
  const problems = aliasProblems(app);
  for (const [name, hash] of files) {
    const path = `${shadcnApp}/${shadcnFolder}/${name}`;
    if (hash === undefined)
      problems.push(`${path} is a folder. ${shadcnMessage}`);
    else if (!generatedFile.test(name))
      problems.push(`${path} isn't a .ts or .tsx file. ${shadcnMessage}`);
    else if (!(name in record))
      problems.push(
        `${path} isn't in ${shadcnApp}/${recordFile}. ${shadcnMessage}`,
      );
    else if (record[name] !== hash)
      problems.push(
        `${path} differs from what the shadcn CLI wrote, recorded in ${shadcnApp}/${recordFile}. ${shadcnMessage}`,
      );
  }
  for (const name of Object.keys(record))
    if (!files.has(name))
      problems.push(
        `${shadcnApp}/${recordFile} lists ${name}, which isn't in ${shadcnApp}/${shadcnFolder}; remove its entry when you remove a shadcn component, because a stale entry hides which files the CLI owns.`,
      );
  return problems;
}
