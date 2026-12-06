import { stripVTControlCharacters } from 'node:util';
import { deepStrictEqual, ok } from 'node:assert/strict';
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cruise } from 'dependency-cruiser';
import extractDepcruiseOptions from 'dependency-cruiser/config-utl/extract-depcruise-options';
import existingCases from './boundary-cases.mjs';
import { workspaceBoundaryCases } from './rule-cases.mjs';
export const boundaryFixtures = [...existingCases, ...workspaceBoundaryCases];

const repository = fileURLToPath(new URL('../', import.meta.url));
const config = createRequire(import.meta.url)('./dependency-cruiser.cjs');
async function planted(files) {
  const previous = process.cwd();
  const root = mkdtempSync(join(tmpdir(), 'porcelain-boundary-'));
  try {
    mkdirSync(join(root, 'node_modules/@effect'), { recursive: true });
    mkdirSync(join(root, 'node_modules/@porcelain'), { recursive: true });
    symlinkSync(
      join(repository, 'node_modules/effect'),
      join(root, 'node_modules/effect'),
      'dir',
    );
    symlinkSync(
      join(repository, 'node_modules/@effect/platform-node'),
      join(root, 'node_modules/@effect/platform-node'),
      'dir',
    );
    symlinkSync(
      join(root, 'packages/process'),
      join(root, 'node_modules/@porcelain/process'),
      'dir',
    );
    const fixtureConfig = {
      ...config,
      options: { ...config.options, tsConfig: { fileName: 'tsconfig.json' } },
    };
    writeFileSync(
      join(root, 'dependency-cruiser.cjs'),
      `module.exports = ${JSON.stringify(fixtureConfig)};`,
    );
    writeFileSync(
      join(root, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: { module: 'nodenext', moduleResolution: 'nodenext' },
      }),
    );
    for (const [file, source] of Object.entries({
      'packages/process/src/index.ts': 'export const value = 1;',
      'packages/process/package.json': JSON.stringify({
        name: '@porcelain/process',
        exports: './src/index.ts',
      }),
      ...files,
    })) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), source);
    }
    const owners = new Set(
      Object.keys(files).flatMap(
        (file) => /^((?:apps|packages)\/([^/]+))\//.exec(file)?.[1] ?? [],
      ),
    );
    for (const owner of owners) {
      const name = owner.split('/')[1];
      if (owner === 'packages/process') continue;
      mkdirSync(join(root, owner), { recursive: true });
      writeFileSync(
        join(root, owner, 'package.json'),
        JSON.stringify({
          name: `@porcelain/${name}`,
          exports: { './*': './*' },
        }),
      );
      symlinkSync(
        join(root, owner),
        join(root, 'node_modules/@porcelain', name),
        'dir',
      );
    }
    process.chdir(root);
    const result = await cruise(Object.keys(files), {
      ...(await extractDepcruiseOptions(join(root, 'dependency-cruiser.cjs'))),
      outputType: 'err',
    });
    ok(typeof result.output === 'string');
    const violations = [
      ...stripVTControlCharacters(result.output).matchAll(/error ([a-z-]+):/g),
    ].map((match) => match[1]);
    deepStrictEqual(
      result.exitCode === 0,
      violations.length === 0,
      result.output,
    );
    return violations;
  } finally {
    process.chdir(previous);
    rmSync(root, { recursive: true, force: true });
  }
}
export async function runBoundaryFixture(entry) {
  deepStrictEqual(await planted(entry.valid), [], `${entry.rule}: valid`);
  const violations = await planted(entry.invalid);
  deepStrictEqual(
    violations.filter((rule) => rule === entry.rule).length,
    entry.errors ?? 1,
    `${entry.rule}: invalid produced ${violations.join(', ')}`,
  );
  process.stdout.write(
    `PASS ${entry.rule}: valid accepted; planted violation rejected\n`,
  );
}

export function checkBoundaryCoverage() {
  const covered = new Set(boundaryFixtures.map((entry) => entry.rule));
  deepStrictEqual(
    config.forbidden
      .filter((entry) => !covered.has(entry.name))
      .map((entry) => entry.name),
    [],
    'Every graph guarantee has a valid and invalid planted fixture.',
  );
}

if (import.meta.main) {
  for (const entry of boundaryFixtures) await runBoundaryFixture(entry);
  checkBoundaryCoverage();
  process.stdout.write(
    `PASS ${boundaryFixtures.length} boundary fixture pairs; temporary files removed\n`,
  );
}
