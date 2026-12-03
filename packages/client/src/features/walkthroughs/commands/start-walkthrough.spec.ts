import { expect, it } from 'vite-plus/test';
import { Exit } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import type { StartWalkthroughRequest } from '@porcelain/contracts/walkthroughs';
import { walkthroughStartBinding } from './start-walkthrough.ts';

const loaded = {
  kind: 'available' as const,
  account: 'fixture',
  pullRequests: [
    {
      number: 8,
      headBranch: 'feature',
      state: 'open' as const,
      title: 'Change',
      url: 'https://github.com/fixture/project/pull/8',
      draft: false,
      baseBranch: 'main',
      updatedAt: '2026-11-10T00:00:00Z',
      checksTruncated: false,
    },
  ],
  truncated: false,
  recentlyClosedSince: '2026-11-01T00:00:00Z',
};

it.each([
  {
    label: 'displayed run and failed list',
    pulls: AsyncResult.fail('offline'),
    displayedRun: { pullRequestNumber: 7 },
    expected: { pullRequestNumber: 7 },
  },
  {
    label: 'displayed run and loaded list naming replacement PR',
    pulls: AsyncResult.success(loaded),
    displayedRun: { pullRequestNumber: 7 },
    expected: { base: 'refs/remotes/origin/main', pullRequestNumber: 8 },
  },
  {
    label: 'displayed run and loaded list has no open PR for the branch',
    pulls: AsyncResult.success({
      ...loaded,
      pullRequests: loaded.pullRequests.map((pull) => ({
        ...pull,
        number: 7,
        state: 'closed' as const,
      })),
    }),
    displayedRun: { pullRequestNumber: 7 },
    expected: { pullRequestNumber: 7 },
  },
  {
    label: 'no run and loaded list refreshing',
    pulls: AsyncResult.success(loaded, { waiting: true }),
    displayedRun: undefined,
    expected: { base: 'refs/remotes/origin/main', pullRequestNumber: 8 },
  },
  {
    label: 'no run and never loaded list',
    pulls: AsyncResult.initial(true),
    displayedRun: undefined,
    expected: {},
  },
])('sends the request for $label', ({ pulls, displayedRun, expected }) => {
  const requests: StartWalkthroughRequest[] = [];
  const command = walkthroughStartBinding(
    [
      AsyncResult.initial(),
      async (request) => {
        requests.push(request);
        return Exit.succeed(undefined);
      },
    ],
    { pulls, branch: 'feature', displayedRun },
  );
  command.start();
  expect(requests).toEqual([expected]);
});

it("compares against the open PR's target branch unless a base was chosen", () => {
  const requests: StartWalkthroughRequest[] = [];
  const pulls = AsyncResult.success({
    ...loaded,
    pullRequests: loaded.pullRequests.map((pull) => ({
      ...pull,
      headBranch: 'spanish-catalog',
      baseBranch: 'feat/spanish',
    })),
  });
  const send = async (request: StartWalkthroughRequest) => {
    requests.push(request);
    return Exit.succeed(undefined);
  };
  walkthroughStartBinding([AsyncResult.initial(), send], {
    pulls,
    branch: 'spanish-catalog',
    displayedRun: undefined,
  }).start();
  walkthroughStartBinding([AsyncResult.initial(), send], {
    pulls,
    branch: 'spanish-catalog',
    displayedRun: undefined,
    base: 'refs/remotes/origin/development',
  }).start();
  expect(requests).toEqual([
    { base: 'refs/remotes/origin/feat/spanish', pullRequestNumber: 8 },
    { base: 'refs/remotes/origin/development', pullRequestNumber: 8 },
  ]);
});
