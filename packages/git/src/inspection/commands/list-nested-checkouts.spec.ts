import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vite-plus/test';
import { gitLimits } from '../../../spec/fixtures/git-limits.ts';
import { listNestedCheckouts } from './list-nested-checkouts.ts';

let checkout: string;
const git = (...args: string[]) =>
  execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' });
const write = (name: string, content: string) => {
  mkdirSync(join(checkout, name, '..'), { recursive: true });
  writeFileSync(join(checkout, name), content);
};
const list = () =>
  Effect.runPromise(
    listNestedCheckouts(checkout, gitLimits).pipe(
      Effect.provide(NodeServices.layer),
    ),
  );

beforeEach(() => {
  checkout = mkdtempSync(join(temporaryRoot, 'porcelain-nested-'));
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  write('tracked/readme.md', 'Tracked\n');
  git('add', '--all');
  git('commit', '-qm', 'Prepare baseline');
});
afterEach(() => rmSync(checkout, { recursive: true, force: true }));

it('lists worktrees and repositories inside the checkout, however deep, and nothing else', async () => {
  git('worktree', 'add', '-q', 'tracked/agent');
  git('worktree', 'add', '-q', '.claude/worktrees/agent-a');
  git('init', '-q', 'untracked/deeper/clone');
  write('untracked/notes.md', 'Untracked\n');
  write('loose.md', 'Untracked\n');

  expect((await list()).toSorted()).toEqual([
    '.claude/worktrees/agent-a',
    'tracked/agent',
    'untracked/deeper/clone',
  ]);
});

it('lists nothing when the checkout holds no other checkout', async () => {
  write('untracked/notes.md', 'Untracked\n');

  expect(await list()).toEqual([]);
});
