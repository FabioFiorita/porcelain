import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vite-plus/test';
import { prove, unitTestCommand } from './git.ts';

let repository: string;
let base: string;
const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: repository, encoding: 'utf8' }).trim();
const write = (path: string, text: string) =>
  writeFileSync(join(repository, path), text);
const check =
  "node -e \"if (require('./value.js') !== 2) { console.log('value is not 2'); process.exit(1) }\"";

beforeEach(() => {
  repository = mkdtempSync(join(tmpdir(), 'bug-loop-'));
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'loop@example.com');
  git('config', 'user.name', 'loop');
  write('value.js', 'module.exports = 1;\n');
  git('add', '.');
  git('commit', '-q', '-m', 'base');
  base = git('rev-parse', 'HEAD');
});

afterEach(() => rmSync(repository, { recursive: true, force: true }));

it('fails the test without an uncommitted fix, passes it with the fix and restores the checkout', () => {
  write('value.js', 'module.exports = 2;\n');
  write('value.spec.ts', 'expect 2\n');
  const proof = prove(
    repository,
    base,
    ['value.spec.ts'],
    check,
    'value is not 2',
  );
  expect(proof.fixFiles).toEqual(['value.js']);
  expect([proof.red?.exit, proof.red?.matched, proof.green?.exit]).toEqual([
    1,
    true,
    0,
  ]);
  expect(readFileSync(join(repository, 'value.js'), 'utf8')).toBe(
    'module.exports = 2;\n',
  );
});

it('reverts a committed fix and a new fix file for the red run, then restores both', () => {
  write('helper.js', 'module.exports = 2;\n');
  write('value.js', "module.exports = require('./helper.js');\n");
  write('value.spec.ts', 'expect 2\n');
  git('add', '.');
  git('commit', '-q', '-m', 'fix');
  const proof = prove(
    repository,
    base,
    ['value.spec.ts'],
    check,
    'value is not 2',
  );
  expect(proof.fixFiles).toEqual(['helper.js', 'value.js']);
  expect([proof.red?.exit, proof.red?.matched, proof.green?.exit]).toEqual([
    1,
    true,
    0,
  ]);
  expect(existsSync(join(repository, 'helper.js'))).toBe(true);
  expect(git('status', '--porcelain')).toBe('');
});

it('records a red run that passes when the test does not depend on the fix', () => {
  write('value.js', 'module.exports = 2;\n');
  write('value.spec.ts', 'expect anything\n');
  const proof = prove(
    repository,
    base,
    ['value.spec.ts'],
    'true',
    'value is not 2',
  );
  expect([proof.red?.exit, proof.red?.matched, proof.green?.exit]).toEqual([
    0,
    false,
    0,
  ]);
});

it('refuses a test that did not change since the base', () => {
  write('value.js', 'module.exports = 2;\n');
  expect(() =>
    prove(repository, base, ['value.spec.ts'], check, 'value is not 2'),
  ).toThrow(
    'value.spec.ts did not change since the base; the proving test must be new or changed with the fix, so it fails on the base',
  );
});

const checkout = resolve(import.meta.dirname, '../../../..');

it('runs a passing unit spec with an exit code of 0 by default', () => {
  const command = unitTestCommand(checkout, [
    '.agents/skills/bug-loop/scripts/case.spec.ts',
  ]);
  const run = spawnSync('sh', ['-c', command], {
    cwd: checkout,
    encoding: 'utf8',
    env: { ...process.env, CI: '1' },
  });
  expect({ command, exit: run.status }).toEqual({
    command:
      'pnpm test --project @porcelain/verification .agents/skills/bug-loop/scripts/case.spec.ts',
    exit: 0,
  });
});

it('asks for a runner when a test is outside the unit projects', () => {
  expect(() =>
    unitTestCommand(checkout, ['apps/web/spec/e2e/access-disconnect.e2e.ts']),
  ).toThrow(
    'apps/web/spec/e2e/access-disconnect.e2e.ts is not in a unit test project; pass --command with the runner that runs it',
  );
});
