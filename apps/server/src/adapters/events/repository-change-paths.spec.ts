import { expect, it } from 'vite-plus/test';
import {
  administrativeDirectory,
  repositoryChange,
} from './repository-change-paths.ts';

const COMMON = '/repo/.git';
const at = (...paths: string[]) => paths.map((path) => ({ path }));

it('keeps an index write in a linked worktree to that worktree', () => {
  expect(
    repositoryChange(COMMON, at('/repo/.git/worktrees/feature/index')),
  ).toEqual({
    checkouts: new Set(['worktrees/feature']),
    inventory: false,
    ignoreRules: false,
  });
});

it('keeps an index write in the main worktree to the main worktree', () => {
  expect(repositoryChange(COMMON, at('/repo/.git/index'))).toEqual({
    checkouts: new Set(['']),
    inventory: false,
    ignoreRules: false,
  });
});

it('reads the inventory and ignore rules again when a worktree switches branch or appears', () => {
  expect(
    repositoryChange(
      COMMON,
      at('/repo/.git/worktrees/feature/HEAD', '/repo/.git/worktrees/new'),
    ),
  ).toEqual({
    checkouts: new Set(['worktrees/feature', 'worktrees/new']),
    inventory: true,
    ignoreRules: true,
  });
  expect(repositoryChange(COMMON, at('/repo/.git/HEAD'))).toEqual({
    checkouts: new Set(['']),
    inventory: true,
    ignoreRules: false,
  });
});

it('tells every worktree when a shared branch moves and rereads the inventory', () => {
  expect(repositoryChange(COMMON, at('/repo/.git/refs/heads/feature'))).toEqual(
    { checkouts: 'every', inventory: true, ignoreRules: false },
  );
  expect(repositoryChange(COMMON, at('/repo/.git/packed-refs'))).toEqual({
    checkouts: 'every',
    inventory: true,
    ignoreRules: false,
  });
});

it('tells every worktree about fetched remote branches without rereading the inventory', () => {
  expect(
    repositoryChange(COMMON, at('/repo/.git/refs/remotes/origin/main')),
  ).toEqual({ checkouts: 'every', inventory: false, ignoreRules: false });
});

it('rereads ignore rules when shared exclude rules or configuration change', () => {
  expect(repositoryChange(COMMON, at('/repo/.git/info/exclude'))).toEqual({
    checkouts: 'every',
    inventory: false,
    ignoreRules: true,
  });
  expect(repositoryChange(COMMON, at('/repo/.git/config'))).toEqual({
    checkouts: 'every',
    inventory: false,
    ignoreRules: true,
  });
});

it('ignores lock files, paths outside the repository and empty batches', () => {
  expect(
    repositoryChange(
      COMMON,
      at(
        '/repo/.git/worktrees/feature/index.lock',
        '/repo/.git/HEAD.lock',
        '/elsewhere/index',
      ),
    ),
  ).toBeUndefined();
  expect(repositoryChange(COMMON, [])).toBeUndefined();
});

it('treats a change to the repository folder itself as a change to everything', () => {
  expect(repositoryChange(COMMON, at('/repo/.git'))).toEqual({
    checkouts: 'every',
    inventory: true,
    ignoreRules: true,
  });
});

it('places a worktree by the folder its .git points to', () => {
  expect(administrativeDirectory({ kind: 'directory' })).toBe('');
  expect(
    administrativeDirectory({
      kind: 'file',
      gitdir: '/repo/.git/worktrees/feature',
    }),
  ).toBe('worktrees/feature');
  expect(
    administrativeDirectory({ kind: 'file', gitdir: '/elsewhere/feature.git' }),
  ).toBeUndefined();
});
