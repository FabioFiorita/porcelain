import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, expect, it } from 'vite-plus/test';
import { changedPaths, checkPlan, unitTestArgs } from './check-plan.ts';

const repositoryRoot = join(import.meta.dirname, '..');
const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function repository(branch = 'main') {
  const root = mkdtempSync(join(temporaryRoot, 'porcelain-check-plan-'));
  roots.push(root);
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=CI fixture',
        '-c',
        'user.email=ci-fixture@example.invalid',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      { cwd: root, encoding: 'utf8' },
    ).trim();
  const write = (path: string, text = `export const path = '${path}';\n`) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const commit = (path: string) => {
    write(path);
    git('add', '--', path);
    git('commit', '--quiet', '-m', path);
    return git('rev-parse', 'HEAD');
  };
  git('init', '--quiet', `--initial-branch=${branch}`);
  const start = commit('README.md');
  return { root, git, write, commit, start };
}

function featureBranch() {
  const fixture = repository();
  fixture.git('switch', '--quiet', '-c', 'feature');
  fixture.commit('packages/access/src/committed.ts');
  fixture.git('switch', '--quiet', 'main');
  fixture.commit('packages/files/src/later-on-main.ts');
  fixture.git('switch', '--quiet', 'feature');
  fixture.write('README.md', 'Edited before committing.\n');
  fixture.write('packages/git/src/staged.ts');
  fixture.git('add', '--', 'packages/git/src/staged.ts');
  fixture.write('apps/web/src/untracked.ts');
  return fixture;
}

it('checks committed, staged, unstaged and untracked changes since the branch left main', () => {
  expect(changedPaths(featureBranch().root, {})).toEqual([
    'README.md',
    'apps/web/src/untracked.ts',
    'packages/access/src/committed.ts',
    'packages/git/src/staged.ts',
  ]);
});

it('checks everything when asked for all checks on a branch with changes', () => {
  expect(changedPaths(featureBranch().root, { all: true })).toBeUndefined();
});

it('checks everything on main, even with uncommitted changes', () => {
  const { root, write } = repository();
  write('packages/access/src/uncommitted.ts');
  expect(changedPaths(root, {})).toBeUndefined();
});

it('checks everything when no main branch exists to compare with', () => {
  const { root, git, commit } = repository('trunk');
  git('switch', '--quiet', '-c', 'feature');
  commit('packages/access/src/committed.ts');
  expect(changedPaths(root, {})).toBeUndefined();
});

it.each([
  {
    title: 'compares only the pull request base with HEAD in CI',
    release: 'false',
    pullRequest: true,
    expected: ['packages/access/src/committed.ts'],
  },
  {
    title: 'checks everything in the CI release lane',
    release: 'true',
    pullRequest: true,
    expected: undefined,
  },
  {
    title: 'checks everything in CI without a pull request base',
    release: 'false',
    pullRequest: false,
    expected: undefined,
  },
])('$title', ({ release, pullRequest, expected }) => {
  const { root, git, write, commit, start } = repository();
  git('switch', '--quiet', '-c', 'feature');
  commit('packages/access/src/committed.ts');
  write('packages/git/src/uncommitted.ts');
  expect(
    changedPaths(
      root,
      { ci: true },
      {
        RELEASE_LANE: release,
        DIFF_BASE: pullRequest ? start : undefined,
      },
    ),
  ).toEqual(expected);
});

it('runs every affected unit project in one Vitest run, including both mobile projects', () => {
  expect(
    unitTestArgs(
      checkPlan('unit', ['apps/mobile/src/changed.ts'], repositoryRoot),
      repositoryRoot,
    ),
  ).toEqual([
    'test',
    'run',
    '--project',
    '@porcelain/verification',
    '--project',
    '@porcelain/mobile',
    '--project',
    '@porcelain/mobile-screens',
  ]);
});

it('starts no Vitest run when the changes affect no unit project', () => {
  expect(
    unitTestArgs(
      checkPlan('unit', ['README.md'], repositoryRoot),
      repositoryRoot,
    ),
  ).toBeUndefined();
});
