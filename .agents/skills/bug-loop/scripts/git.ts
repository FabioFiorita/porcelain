import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { Schema } from 'effect';
import { Refusal } from '../../verify-core/cli.ts';
import type { Proof } from './case.ts';

const git = (cwd: string, args: readonly string[]) =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 ** 2,
  });

const testFile = /\.(?:spec|test|e2e|integration)\.tsx?$/;
const outputLines = 60;

export function head(cwd: string): string {
  return git(cwd, ['rev-parse', 'HEAD']).trim();
}

export function clean(cwd: string): boolean {
  return git(cwd, ['status', '--porcelain']).trim() === '';
}

export function changedSince(cwd: string, base: string): string[] {
  const tracked = git(cwd, ['diff', '--name-only', base]);
  const untracked = git(cwd, ['ls-files', '--others', '--exclude-standard']);
  return [
    ...new Set(
      `${tracked}\n${untracked}`
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ].toSorted();
}

function atBase(cwd: string, base: string, path: string): Buffer | undefined {
  const exists = spawnSync('git', ['cat-file', '-e', `${base}:${path}`], {
    cwd,
  });
  if (exists.status !== 0) return undefined;
  return execFileSync('git', ['show', `${base}:${path}`], {
    cwd,
    maxBuffer: 64 * 1024 ** 2,
  });
}

function put(cwd: string, path: string, content: Buffer | undefined) {
  const file = join(cwd, path);
  if (content === undefined) {
    rmSync(file, { force: true });
    return;
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function withoutFix<T>(
  cwd: string,
  base: string,
  fixFiles: readonly string[],
  run: () => T,
): T {
  const current = fixFiles.map((path) => {
    const file = join(cwd, path);
    return {
      path,
      content: existsSync(file) ? readFileSync(file) : undefined,
    };
  });
  try {
    for (const { path } of current) put(cwd, path, atBase(cwd, base, path));
    return run();
  } finally {
    for (const { path, content } of current) put(cwd, path, content);
  }
}

function excerpt(output: string, failsWith: string): string {
  const lines = output.split('\n');
  const found = lines.findIndex((line) => line.includes(failsWith));
  const start =
    found === -1
      ? Math.max(0, lines.length - outputLines)
      : Math.max(0, found - 5);
  return lines
    .slice(start, start + outputLines)
    .join('\n')
    .trim();
}

function runTests(cwd: string, command: string, failsWith: string) {
  const result = spawnSync('sh', ['-c', command], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 ** 2,
    env: { ...process.env, CI: '1', FORCE_COLOR: '0', NO_COLOR: '1' },
  });
  const output = stripVTControlCharacters(
    [result.stdout ?? '', result.stderr ?? ''].join('\n'),
  );
  return {
    exit: result.status ?? 1,
    output: excerpt(output, failsWith),
    matched: output.includes(failsWith),
  };
}

export function splitChanges(
  changed: readonly string[],
  tests: readonly string[],
): { tests: string[]; fixFiles: string[] } {
  const missing = tests.filter((test) => !changed.includes(test));
  if (missing.length > 0)
    throw new Refusal(
      `${missing.join(', ')} did not change since the base; the proving test must be new or changed with the fix, so it fails on the base`,
    );
  const fixFiles = changed.filter(
    (path) => !tests.includes(path) && !testFile.test(path),
  );
  if (fixFiles.length === 0)
    throw new Refusal(
      'no fix found: every change since the base is a test file',
    );
  return { tests: [...tests], fixFiles };
}

const listedSchema = Schema.fromJsonString(
  Schema.Array(
    Schema.Struct({ file: Schema.String, projectName: Schema.String }),
  ),
);

export function unitTestCommand(cwd: string, tests: readonly string[]): string {
  const folder = mkdtempSync(join(tmpdir(), 'bug-loop-tests-'));
  const listing = join(folder, 'tests.json');
  try {
    spawnSync(
      'pnpm',
      ['exec', 'vp', 'test', 'list', `--json=${listing}`, ...tests],
      {
        cwd,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 ** 2,
        env: { ...process.env, CI: '1' },
      },
    );
    const listed = existsSync(listing)
      ? Schema.decodeUnknownSync(listedSchema)(readFileSync(listing, 'utf8'))
      : [];
    const projects = tests.map((test) => ({
      test,
      names: new Set(
        listed
          .filter((entry) => entry.file === resolve(cwd, test))
          .map((entry) => entry.projectName),
      ),
    }));
    const outside = projects.filter((project) => project.names.size === 0);
    if (outside.length > 0)
      throw new Refusal(
        `${outside.map((project) => project.test).join(', ')} is not in a unit test project; pass --command with the runner that runs it`,
      );
    const names = [
      ...new Set(projects.flatMap((project) => [...project.names])),
    ];
    return `pnpm test ${names.map((name) => `--project ${name}`).join(' ')} ${tests.join(' ')}`;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

export function prove(
  cwd: string,
  base: string,
  tests: readonly string[],
  command: string,
  failsWith: string,
): Proof {
  const split = splitChanges(changedSince(cwd, base), tests);
  const red = withoutFix(cwd, base, split.fixFiles, () =>
    runTests(cwd, command, failsWith),
  );
  const green = runTests(cwd, command, failsWith);
  return { command, failsWith, ...split, red, green };
}
