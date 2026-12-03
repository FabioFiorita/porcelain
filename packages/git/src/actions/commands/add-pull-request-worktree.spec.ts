import { NodeServices } from '@effect/platform-node';
import { Effect, type FileSystem, type Path } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vite-plus/test';
import { listWorktrees } from '../../discovery/index.ts';
import { addPullRequestWorktree } from './add-pull-request-worktree.ts';
import { gitLimits } from '../../../spec/fixtures/git-limits.ts';

let root: string;
let main: string;
const git = (path: string, ...args: string[]) =>
  execFileSync('git', ['-C', path, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
const run = <A, E>(
  effect: Effect.Effect<
    A,
    E,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
  >,
) => Effect.runPromise(effect.pipe(Effect.provide(NodeServices.layer)));
const request = () =>
  run(
    Effect.gen(function* () {
      const repository = yield* listWorktrees(main, gitLimits);
      return yield* addPullRequestWorktree(
        {
          commonDirectory: join(main, '.git'),
          repositoryIdentity: repository.repositoryIdentity,
          branch: 'feat/catalog',
          baseBranch: 'feat/spanish',
        },
        gitLimits,
      );
    }),
  );

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'porcelain-pr-worktree-'));
  main = join(root, 'shop');
  const remote = join(root, 'remote.git');
  const author = join(root, 'author');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  execFileSync('git', ['clone', '-q', remote, author], { stdio: 'ignore' });
  git(author, 'config', 'user.email', 'author@example.com');
  git(author, 'config', 'user.name', 'Author');
  writeFileSync(join(author, 'README.md'), 'shop\n');
  git(author, 'add', '--all');
  git(author, 'commit', '-qm', 'Start');
  git(author, 'push', '-q', 'origin', 'main');
  execFileSync('git', ['clone', '-q', remote, main], { stdio: 'ignore' });
  git(author, 'switch', '-qc', 'feat/spanish');
  writeFileSync(join(author, 'spanish.md'), 'hola\n');
  git(author, 'add', '--all');
  git(author, 'commit', '-qm', 'Spanish');
  git(author, 'switch', '-qc', 'feat/catalog');
  writeFileSync(join(author, 'catalog.md'), 'catalog\n');
  git(author, 'add', '--all');
  git(author, 'commit', '-qm', 'Catalog');
  git(author, 'push', '-q', 'origin', 'feat/spanish', 'feat/catalog');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

it('fetches the pull request and its target, then checks the branch out beside the repository', async () => {
  const opened = await request();
  const folder = join(root, 'shop-worktrees', 'feat-catalog');
  expect(opened).toEqual({ path: folder, created: true });
  expect(git(folder, 'symbolic-ref', 'HEAD')).toBe('refs/heads/feat/catalog');
  expect(git(folder, 'rev-parse', '--abbrev-ref', '@{upstream}')).toBe(
    'origin/feat/catalog',
  );
  expect(git(main, 'rev-parse', 'refs/remotes/origin/feat/spanish')).toBe(
    git(join(root, 'author'), 'rev-parse', 'feat/spanish'),
  );
});

it('returns the existing checkout when the branch already has one', async () => {
  await request();
  expect(await request()).toEqual({
    path: join(root, 'shop-worktrees', 'feat-catalog'),
    created: false,
  });
});

it('refuses to write into a folder that already exists', async () => {
  const folder = join(root, 'shop-worktrees', 'feat-catalog');
  mkdirSync(folder, { recursive: true });
  await expect(request()).rejects.toThrow(
    `A folder already exists at ${folder}. Move it, then try again.`,
  );
  expect(git(main, 'worktree', 'list', '--porcelain')).not.toContain(
    'feat/catalog',
  );
});
