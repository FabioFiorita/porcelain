import { Effect } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { expect, it } from 'vite-plus/test';
import type { GitNotice } from '../rules/index.ts';
import { runNetworkAction, type GitMenuControls } from './git-menu.ts';

it('refuses Pull when the computer’s settings cannot be read before reading Git or running anything', async () => {
  const notices: GitNotice[] = [];
  const calls: string[] = [];
  const menu: GitMenuControls = {
    details: {
      result: AsyncResult.initial(),
      read: () =>
        Effect.sync(() => {
          calls.push('read');
          throw new Error('Pull must not read Git status');
        }),
    },
    enableDetails: () => calls.push('enable'),
    pull: {
      kind: 'blocked',
      reason:
        'Changes & Git settings could not be read. The computer is offline.',
    },
    notify: (notice) => notices.push(notice),
    onProgress: () => calls.push('progress'),
    onResult: (notice) => notices.push(notice),
  };

  await Effect.runPromise(
    runNetworkAction(
      menu,
      {
        run: () =>
          Effect.sync(() => {
            calls.push('run');
            throw new Error('Pull must not run');
          }),
      },
      'pull',
      undefined,
    ),
  );

  expect(calls).toEqual([]);
  expect(notices).toEqual([
    {
      title: 'Pull did not run',
      description:
        'Changes & Git settings could not be read. The computer is offline.',
      type: 'error',
    },
  ]);
});

it('stops a push whose place was never shown when Git settings send it to another branch, and names it', async () => {
  const notices: GitNotice[] = [];
  const branch = {
    name: 'topic',
    upstream: 'origin/main',
    ahead: 1,
    behind: 0,
  };
  const menu: GitMenuControls = {
    details: {
      result: AsyncResult.initial(),
      read: () =>
        Effect.succeed({
          environmentId: '44444444-4444-4444-8444-444444444444',
          worktreeId: '0123456789abcdef0123456789abcdef',
          statusToken: 'a'.repeat(64),
          consistency: 'best-effort',
          headOid: undefined,
          inProgress: undefined,
          mergeHeadOid: undefined,
          headCommit: undefined,
          changes: [],
          branch: {
            ...branch,
            remoteName: 'origin',
            sourceRef: 'refs/heads/main',
            upstreamOid: undefined,
            pushTarget: {
              remoteName: 'origin',
              destinationRef: 'refs/heads/main',
              ahead: undefined,
            },
            stashes: [],
            discarded: [],
          },
        }),
    },
    enableDetails: () => undefined,
    pull: { kind: 'ready', strategy: 'merge' },
    notify: (notice) => notices.push(notice),
    onProgress: () => undefined,
    onResult: (notice) => notices.push(notice),
  };

  await Effect.runPromise(
    runNetworkAction(
      menu,
      { run: () => Effect.die(new Error('Push must not run')) },
      'push',
      branch,
    ),
  );

  expect(notices).toEqual([
    {
      title: 'Push did not run',
      description:
        'Your Git settings push this branch to `origin/main`. Push again if that is where it should go.',
      type: 'error',
    },
  ]);
});
