import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vite-plus/test';
import { gitLimits } from '../../../spec/fixtures/git-limits.ts';
import { checkRemote, recordRemoteMove } from './check-remote.ts';

let base: string;
let clone: string;

const git = (dir: string, ...args: string[]) =>
  execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
const check = () =>
  Effect.runPromise(
    checkRemote(clone, gitLimits).pipe(Effect.provide(NodeServices.layer)),
  );
const publish = () => {
  const other = join(base, 'other');
  git(other, 'commit', '-q', '--allow-empty', '-m', 'theirs');
  git(other, 'push', '-q', 'origin', 'main');
  return git(other, 'rev-parse', 'HEAD');
};
const state = () => [
  git(clone, 'rev-parse', 'HEAD', 'main'),
  git(clone, 'status', '--porcelain'),
  readFileSync(join(clone, 'notes.txt'), 'utf8'),
];

beforeEach(() => {
  base = mkdtempSync(join(temporaryRoot, 'check-remote-'));
  clone = join(base, 'clone');
  const other = join(base, 'other');
  execFileSync('git', [
    'init',
    '-q',
    '--bare',
    '-b',
    'main',
    join(base, 'far'),
  ]);
  execFileSync('git', ['init', '-q', '-b', 'main', other]);
  git(other, 'config', 'user.name', 'T');
  git(other, 'config', 'user.email', 't@e');
  writeFileSync(join(other, 'notes.txt'), 'one\n');
  git(other, 'add', '.');
  git(other, 'commit', '-q', '-m', 'one');
  git(other, 'remote', 'add', 'origin', join(base, 'far'));
  git(other, 'push', '-q', 'origin', 'main');
  execFileSync('git', ['clone', '-q', join(base, 'far'), clone]);
});

afterEach(() => rmSync(base, { recursive: true, force: true }));

it('finds new commits and moves only the remote branch, never the checked-out one', async () => {
  expect(await check()).toEqual({ kind: 'up-to-date' });
  writeFileSync(join(clone, 'notes.txt'), 'mine\n');
  const before = state();
  const from = git(clone, 'rev-parse', 'origin/main');
  const to = publish();
  const found = await check();
  expect(found).toEqual({
    kind: 'moved',
    trackingRef: 'refs/remotes/origin/main',
    from,
    to,
  });
  expect(git(clone, 'rev-parse', 'origin/main')).toBe(from);
  await Effect.runPromise(
    recordRemoteMove(
      clone,
      { trackingRef: 'refs/remotes/origin/main', from, to },
      gitLimits,
    ).pipe(Effect.provide(NodeServices.layer)),
  );
  expect(git(clone, 'rev-parse', 'origin/main')).toBe(to);
  expect(state()).toEqual(before);
  expect(git(clone, 'for-each-ref', 'refs/porcelain')).toBe('');
});

it('leaves the remote branch where a fetch by hand put it meanwhile', async () => {
  const from = git(clone, 'rev-parse', 'origin/main');
  const to = publish();
  await check();
  const newest = publish();
  git(clone, 'fetch', '-q', 'origin');
  await Effect.runPromise(
    recordRemoteMove(
      clone,
      { trackingRef: 'refs/remotes/origin/main', from, to },
      gitLimits,
    ).pipe(Effect.provide(NodeServices.layer)),
  );
  expect(git(clone, 'rev-parse', 'origin/main')).toBe(newest);
  expect(git(clone, 'for-each-ref', 'refs/porcelain')).toBe('');
});

it('says a person is needed when the remote wants a key, and never lets SSH ask', async () => {
  mkdirSync(join(base, 'bin'));
  const ssh = join(base, 'bin', 'ssh');
  const asked = join(base, 'asked');
  writeFileSync(
    ssh,
    `#!/bin/sh\necho "$@" > ${asked}\necho 'git@example.com: Permission denied (publickey).' >&2\nexit 255\n`,
    { mode: 0o755 },
  );
  git(clone, 'config', 'core.sshCommand', ssh);
  git(clone, 'remote', 'set-url', 'origin', 'git@example.com:team/app.git');
  expect(await check()).toEqual({ kind: 'needs-person' });
  expect(readFileSync(asked, 'utf8')).toContain('BatchMode=yes');
});

it('stays quiet when the remote cannot be reached or the branch has none', async () => {
  git(clone, 'remote', 'set-url', 'origin', join(base, 'gone'));
  expect(await check()).toEqual({ kind: 'unreachable' });
  git(clone, 'switch', '-qc', 'local-only');
  expect(await check()).toEqual({ kind: 'no-remote' });
});

it.each([
  'fatal: unable to get password from user',
  "fatal: could not read Username for 'https://example.com': terminal prompts disabled",
  'Host key verification failed.',
])('says a person is needed when Git ends with "%s"', async (message) => {
  mkdirSync(join(base, 'bin'));
  const ssh = join(base, 'bin', 'ssh');
  writeFileSync(ssh, `#!/bin/sh\necho "${message}" >&2\nexit 128\n`, {
    mode: 0o755,
  });
  git(clone, 'config', 'core.sshCommand', ssh);
  git(clone, 'remote', 'set-url', 'origin', 'git@example.com:team/app.git');
  expect(await check()).toEqual({ kind: 'needs-person' });
});
