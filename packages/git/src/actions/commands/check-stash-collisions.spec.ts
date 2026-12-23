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
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import { executeGitAction } from '../actions-git.ts';
import { gitLimits } from '../../../spec/fixtures/git-limits.ts';

let checkout: string;

const git = (...args: string[]) =>
  execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' }).trim();

const write = (path: string, content = `${path}\n`) => {
  mkdirSync(dirname(join(checkout, path)), { recursive: true });
  writeFileSync(join(checkout, path), content);
};

const apply = () =>
  Effect.runPromise(
    executeGitAction(
      {
        path: checkout,
        verify: () => Effect.void,
        confirm: () => Effect.void,
        conversionFilters: (read) => read,
      },
      { ...gitLimits, outputBytes: 4096 },
      'req-1',
      {
        action: 'stash-apply',
        stashOid: git('rev-parse', 'refs/stash'),
        restoreIndex: true,
      },
      {
        headOid: git('rev-parse', 'HEAD'),
        branch: 'main',
        inProgress: null,
        mergeHeadOid: null,
        upstreamOid: null,
      },
    ).pipe(Effect.provide(NodeServices.layer), Effect.timeout('20 seconds')),
  );

beforeEach(() => {
  checkout = mkdtempSync(join(temporaryRoot, 'porcelain-stash-collisions-'));
  execFileSync('git', ['init', '-q', '-b', 'main', checkout]);
  git('config', 'user.name', 'T');
  git('config', 'user.email', 't@e');
  write('notes.txt');
  git('add', '.');
  git('commit', '-q', '-m', 'base');
});

afterEach(() => rmSync(checkout, { recursive: true, force: true }));

describe('checkStashCollisions', () => {
  it('restores a stash beside more ignored files than one Git answer may list', async () => {
    write('notes.txt', 'work\n');
    write('new.txt');
    git('stash', 'push', '-q', '--include-untracked');
    write('.git/info/exclude', 'node_modules\n');
    for (let index = 0; index < 200; index += 1)
      write(`node_modules/some-package/dist/file-${index}.js`);
    expect(await apply()).toMatchObject({ state: 'succeeded' });
    expect(git('status', '--porcelain')).toBe('M notes.txt\n?? new.txt');
  });

  it.each([
    ['at the same path', 'build/out.txt', 'build/out.txt', 'build\n'],
    ['where a folder must go', 'build/out.txt', 'build', 'build\n'],
    ['inside a folder the stash replaces', 'log', 'log/today.txt', '*.txt\n'],
  ])(
    'refuses when an ignored file is %s and leaves it alone',
    async (_label, stashed, ignored, rule) => {
      write(stashed);
      git('add', stashed);
      git('stash', 'push', '-q');
      write('.git/info/exclude', rule);
      write(ignored, 'precious\n');
      await expect(apply()).rejects.toMatchObject({
        name: 'GitActionRejectedError',
        reason: 'CHECKOUT_BUSY',
      });
      expect(readFileSync(join(checkout, ignored), 'utf8')).toBe('precious\n');
    },
  );
});
