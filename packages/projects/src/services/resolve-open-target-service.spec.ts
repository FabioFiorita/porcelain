import { Effect, Layer } from 'effect';
import { expect, it } from 'vite-plus/test';
import { FindWorktreeForPathService } from './find-worktree-for-path-service.ts';
import { ResolveOpenTargetService } from './resolve-open-target-service.ts';

const worktree = (id: string, path: string, main: boolean) => ({
  id,
  path,
  main,
  available: true,
});
const projects = [
  {
    id: 'stale-clone',
    repositoryKey: 'github.com/example/widgets',
    available: false,
    worktrees: [
      worktree('stale', '/old/widgets', true),
      worktree('stale-feature', '/src/widgets-feature', false),
    ],
  },
  {
    id: 'widgets',
    repositoryKey: 'github.com/example/widgets',
    available: true,
    worktrees: [
      worktree('feature', '/src/widgets-feature', false),
      worktree('main', '/src/widgets', true),
    ],
  },
];

function resolve(query: { path?: string; pullRequest?: string }) {
  return Effect.runPromise(
    Effect.gen(function* () {
      return yield* (yield* ResolveOpenTargetService).execute({
        projects,
        ...query,
      });
    }).pipe(
      Effect.provide(
        ResolveOpenTargetService.layer.pipe(
          Layer.provide(FindWorktreeForPathService.layer),
        ),
      ),
    ),
  );
}

it('finds the worktree of an available project that holds a folder, not a sibling with the same prefix', async () => {
  await expect(
    resolve({ path: '/src/widgets-feature/src/app' }),
  ).resolves.toEqual({ projectId: 'widgets', worktreeId: 'feature' });
  await expect(resolve({ path: '/src/widgets' })).resolves.toEqual({
    projectId: 'widgets',
    worktreeId: 'main',
  });
});

it('opens a pull request in the main worktree of an available clone', async () => {
  await expect(
    resolve({ pullRequest: 'https://github.com/Example/Widgets/pull/42' }),
  ).resolves.toEqual({
    projectId: 'widgets',
    worktreeId: 'main',
    pullRequest: 42,
  });
});

it.each([
  [{ path: '/elsewhere' }, 'No Porcelain project contains /elsewhere.'],
  [{ path: '/old/widgets' }, 'No Porcelain project contains /old/widgets.'],
  [
    { pullRequest: 'https://github.com/example/other/pull/1' },
    'No Porcelain project is a clone of github.com/example/other.',
  ],
  [
    { pullRequest: 'https://github.com/example/widgets/issues/1' },
    'That is not a GitHub pull request link.',
  ],
  [
    {
      path: '/src/widgets',
      pullRequest: 'https://github.com/example/widgets/pull/1',
    },
    'Give Porcelain either a folder or a pull request link.',
  ],
])('explains why %j opens nothing', async (query, message) => {
  await expect(resolve(query)).rejects.toMatchObject({
    _tag: 'OpenTargetNotFoundError',
    message: expect.stringContaining(message) as unknown,
  });
});
