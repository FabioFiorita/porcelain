import { Effect, FileSystem, Path, Schema } from 'effect';
import { listWorktrees } from '../../discovery/index.ts';
import { gitRead } from '../../shared/commands/run-git.ts';
import type { GitLimits } from '../../shared/dtos/git-limits.ts';

class GitWorktreeAddRefusedError extends Schema.TaggedError<GitWorktreeAddRefusedError>()(
  'GitWorktreeAddRefusedError',
  { message: Schema.String },
) {}

const NETWORK_TIMEOUT_MS = 300_000;

export const addPullRequestWorktree = Effect.fn('Git.addPullRequestWorktree')(
  function* (
    input: {
      commonDirectory: string;
      repositoryIdentity: string;
      branch: string;
      baseBranch: string;
    },
    limits: GitLimits,
  ) {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const repository = yield* listWorktrees(input.commonDirectory, limits);
    if (repository.repositoryIdentity !== input.repositoryIdentity)
      return yield* new GitWorktreeAddRefusedError({
        message: 'The project repository changed. Nothing was created.',
      });
    const ref = `refs/heads/${input.branch}`;
    const existing = repository.worktrees.find((tree) => tree.branch === ref);
    if (existing) return { path: existing.path, created: false };
    const main = repository.worktrees.find((tree) => tree.main);
    if (!main)
      return yield* new GitWorktreeAddRefusedError({
        message: 'The main checkout could not be found. Nothing was created.',
      });
    const git = (args: readonly string[], timeoutMs = limits.readTimeoutMs) =>
      gitRead(input.commonDirectory, args, limits, { timeoutMs });
    for (const branch of [input.branch, input.baseBranch])
      yield* git(['check-ref-format', '--branch', branch]).pipe(
        Effect.catchTag('GitCommandError', () =>
          Effect.fail(
            new GitWorktreeAddRefusedError({
              message: `Git does not accept the branch name ${branch}.`,
            }),
          ),
        ),
      );
    yield* git(
      [
        'fetch',
        '--no-tags',
        '--no-recurse-submodules',
        'origin',
        `+refs/heads/${input.branch}:refs/remotes/origin/${input.branch}`,
        `+refs/heads/${input.baseBranch}:refs/remotes/origin/${input.baseBranch}`,
      ],
      NETWORK_TIMEOUT_MS,
    ).pipe(
      Effect.catchTag('GitCommandError', () =>
        Effect.fail(
          new GitWorktreeAddRefusedError({
            message:
              'The pull request could not be fetched from origin. Check the connection and try again.',
          }),
        ),
      ),
    );
    const folder = path.join(
      path.dirname(main.path),
      `${path.basename(main.path)}-worktrees`,
      input.branch.replaceAll('/', '-'),
    );
    if (yield* fs.exists(folder))
      return yield* new GitWorktreeAddRefusedError({
        message: `A folder already exists at ${folder}. Move it, then try again.`,
      });
    const local = yield* git([
      'rev-parse',
      '--verify',
      '--quiet',
      `${ref}^{commit}`,
    ]).pipe(
      Effect.as(true),
      Effect.catchTag('GitCommandError', () => Effect.succeed(false)),
    );
    yield* git(
      local
        ? ['worktree', 'add', folder, input.branch]
        : [
            'worktree',
            'add',
            '--track',
            '-b',
            input.branch,
            folder,
            `refs/remotes/origin/${input.branch}`,
          ],
      NETWORK_TIMEOUT_MS,
    ).pipe(
      Effect.catchTag('GitCommandError', (error) =>
        Effect.fail(
          new GitWorktreeAddRefusedError({
            message:
              error.stderr.trim().split('\n').at(-1) ||
              'Git could not create the worktree.',
          }),
        ),
      ),
    );
    return { path: folder, created: true };
  },
);
