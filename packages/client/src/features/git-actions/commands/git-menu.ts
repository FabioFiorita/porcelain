import type { gitActionCommands } from './git-action-controller.ts';
import { Cause, Effect, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import type { ReadGitStatusResponse } from '@porcelain/contracts/changes';
import type { GitNotice } from '../rules/feedback.ts';
import type { GitActionStatus } from '../rules/status.ts';
import type { NetworkAction, NetworkInput } from '../rules/network.ts';
import { expectationFor, gitErrorMessage } from '../rules/feedback.ts';
import {
  networkTitle,
  networkTarget,
  networkInput,
  networkNotice,
} from '../rules/network.ts';
import { askedForTarget } from '../rules/push-target.ts';
import { discardedLabel, type DiscardedItem } from '../rules/discarded.ts';
import { restoreStash } from './restore-stash.ts';

export type GitMenuControls = {
  details: {
    result: AsyncResult.AsyncResult<ReadGitStatusResponse, unknown>;
    read: () => Effect.Effect<ReadGitStatusResponse, Cause.UnknownError>;
  };
  enableDetails: () => void;
  pull:
    | { kind: 'ready'; strategy: 'merge' | 'rebase' }
    | { kind: 'blocked'; reason: string };
  notify: (notice: GitNotice) => void;
  onProgress: (open: boolean) => void;
  onResult: (notice: GitNotice) => void;
};

type Runner = Pick<ReturnType<typeof gitActionCommands>, 'run'>;

export const runNetworkAction = Effect.fn('GitMenu.runNetwork')(
  function* (
    menu: GitMenuControls,
    runner: Runner,
    next: NetworkAction,
    displayedBranch: GitActionStatus['branch'],
  ) {
    const { details } = menu;
    const notify = menu.onResult;
    const label = networkTitle(next);
    if (next === 'pull' && menu.pull.kind === 'blocked') {
      notify({
        title: `${label} did not run`,
        description: menu.pull.reason,
        type: 'error',
      });
      return;
    }
    const status = AsyncResult.isSuccess(details.result)
      ? details.result.value
      : undefined;
    const freshlyRead = !status;
    if (freshlyRead) menu.enableDetails();
    const target = networkTarget(
      status ?? (yield* details.read()),
      displayedBranch,
      freshlyRead,
    );
    if (!target.ready) {
      notify({
        title: `${label} did not run`,
        description: target.reason,
        type: 'error',
      });
      return;
    }
    const { looked } = target;
    const unseen =
      freshlyRead && next === 'push' && looked.branch
        ? askedForTarget(looked.branch)
        : undefined;
    if (unseen) {
      notify({
        title: `${label} did not run`,
        description: `Your Git settings push this branch to \`${unseen}\`. Push again if that is where it should go.`,
        type: 'error',
      });
      return;
    }
    const input: NetworkInput = yield* Effect.try({
      try: () =>
        networkInput(
          next,
          looked.branch,
          menu.pull.kind === 'ready' ? menu.pull.strategy : 'merge',
        ),
      catch: (cause) => new Cause.UnknownError(cause, gitErrorMessage(cause)),
    });
    const receipt = yield* Effect.acquireUseRelease(
      Effect.sync(() => menu.onProgress(true)),
      () =>
        runner.run(
          input,
          expectationFor(looked, [], looked.branch?.upstreamOid ?? null),
        ),
      () => Effect.sync(() => menu.onProgress(false)),
    );
    notify(networkNotice(input, receipt, looked.branch));
  },
  (effect, menu, _runner, next) =>
    effect.pipe(
      Effect.catch((error) =>
        Effect.sync(() =>
          menu.onResult({
            title: `${networkTitle(next)} outcome not confirmed`,
            description: gitErrorMessage(error),
            type: 'error',
          }),
        ),
      ),
    ),
);

export const recoverNetworkAction = Effect.fn('GitMenu.recoverNetwork')(
  function* (
    menu: GitMenuControls,
    runner: Pick<ReturnType<typeof gitActionCommands>, 'recover'>,
    input: NetworkInput,
  ) {
    const receipt = yield* runner.recover();
    menu.onResult(networkNotice(input, receipt));
  },
  (effect, menu, _runner, { action }) =>
    effect.pipe(
      Effect.catch((error) =>
        Effect.sync(() =>
          menu.onResult({
            title: `${networkTitle(action)} outcome not confirmed`,
            description: gitErrorMessage(error),
            type: 'error',
          }),
        ),
      ),
    ),
);

export const restoreDiscardedItem = Effect.fn('GitMenu.restoreDiscarded')(
  function* (menu: GitMenuControls, runner: Runner, item: DiscardedItem) {
    const { details, notify } = menu;
    const label = discardedLabel(item);
    let looked = Option.getOrUndefined(AsyncResult.value(details.result));
    if (!looked || AsyncResult.isFailure(details.result)) {
      menu.enableDetails();
      looked = yield* details.read();
    }
    yield* restoreStash(
      runner,
      { stashOid: item.oid, restoreIndex: item.kind !== 'hunk' },
      expectationFor(looked, [item.path], undefined, true),
      notify,
      {
        restored: `Restored the discarded ${label}`,
        failed: `Could not restore the discarded ${label}`,
      },
    );
  },
  (effect, menu, _runner, item) =>
    effect.pipe(
      Effect.catch((error) =>
        Effect.sync(() =>
          menu.notify({
            title: `Could not restore the discarded ${discardedLabel(item)}`,
            description: gitErrorMessage(error),
            type: 'error',
          }),
        ),
      ),
    ),
);
