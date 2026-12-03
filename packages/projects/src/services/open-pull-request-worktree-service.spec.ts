import { Effect } from 'effect';
import { expect, it } from 'vite-plus/test';
import { PullRequestWorktreeCreator } from '@porcelain/projects/ports';
import type { PullRequestWorktreeTarget } from '@porcelain/projects/models';
import { OpenPullRequestWorktreeService } from './open-pull-request-worktree-service.ts';

function setup() {
  const requests: PullRequestWorktreeTarget[] = [];
  const service = Effect.runSync(
    OpenPullRequestWorktreeService.pipe(
      Effect.provide(OpenPullRequestWorktreeService.layer),
      Effect.provideService(PullRequestWorktreeCreator, {
        execute: (input) =>
          Effect.sync(() => {
            requests.push(input);
            return { path: '/srv/shop-worktrees/feat-catalog', created: true };
          }),
      }),
    ),
  );
  return { requests, service };
}

const pull = {
  number: 42,
  state: 'open' as const,
  headBranch: 'feat/catalog',
  baseBranch: 'feat/spanish',
};
const project = {
  number: 42,
  commonDirectory: '/srv/shop/.git',
  repositoryIdentity: 'identity-shop',
};

it("checks out an open pull request's branch and its target", async () => {
  const { requests, service } = setup();
  expect(
    await Effect.runPromise(service.execute({ ...project, pull })),
  ).toEqual({ path: '/srv/shop-worktrees/feat-catalog', created: true });
  expect(requests).toEqual([
    {
      commonDirectory: '/srv/shop/.git',
      repositoryIdentity: 'identity-shop',
      branch: 'feat/catalog',
      baseBranch: 'feat/spanish',
    },
  ]);
});

it.each([
  {
    label: 'an unread pull request',
    pull: undefined,
    message:
      'The pull request could not be read from GitHub. Nothing was created. Try again.',
  },
  {
    label: 'a merged pull request',
    pull: { ...pull, state: 'merged' as const },
    message:
      'Pull request #42 is merged. Only an open pull request can be opened as a worktree.',
  },
  {
    label: 'a pull request from a fork',
    pull: { ...pull, crossRepository: true },
    message: 'Pull requests from forks cannot be opened as a worktree yet.',
  },
])('refuses $label without touching Git', async ({ pull, message }) => {
  const { requests, service } = setup();
  const failure = await Effect.runPromise(
    Effect.flip(service.execute({ ...project, pull })),
  );
  expect(failure.message).toBe(message);
  expect(requests).toEqual([]);
});
