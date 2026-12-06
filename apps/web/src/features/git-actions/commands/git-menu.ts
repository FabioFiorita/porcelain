import { gitErrorMessage } from '@porcelain/client/git-actions/rules';
import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { Cause, Effect, Exit } from 'effect';
import type {
  ReadChangesResponse,
  ReadGitStatusResponse,
} from '@porcelain/contracts/changes';
import type { AsyncResult } from 'effect/reactivity';
import type {
  GitScope,
  GitActionStatus,
  GitNotice,
  NetworkAction,
} from '@porcelain/client/git-actions/rules';
import {
  checkNetworkMenuOutcome,
  networkMenu,
  networkMenuActivity,
  runNetworkMenuAction,
  type NetworkMenu,
  type NetworkMenuActivity,
  type GitMenuControls,
  refreshGitLook,
  restoreDiscardedItem,
  type DiscardedItem,
} from '@porcelain/client/git-actions';
import { useGitAction } from './run-action';
import type {
  Connection,
  ConnectionContext,
} from '@/shared/workspace/connection';

export function useNetworkMenu(
  selection: { connection: Connection; scope: GitScope },
  detailed: boolean,
  outcome: { failed: () => void; succeeded: (notice: GitNotice) => void },
) {
  const network: NetworkMenuActivity & Partial<Pick<NetworkMenu, 'actions'>> =
    useAtomValue<NetworkMenuActivity>(
      detailed ? networkMenu(selection) : networkMenuActivity(selection),
    );
  const run = useAtomSet(runNetworkMenuAction(selection), {
    mode: 'promiseExit',
  });
  const check = useAtomSet(checkNetworkMenuOutcome(selection), {
    mode: 'promiseExit',
  });
  const settle = (exit: Exit.Exit<GitNotice | undefined, unknown>) => {
    if (!Exit.isSuccess(exit) || !exit.value) return;
    if (exit.value.type === 'error') outcome.failed();
    else outcome.succeeded(exit.value);
  };
  return {
    ...network,
    run: (action: NetworkAction) => {
      void run(action).then(settle);
    },
    checkOutcome: () => {
      void check().then(settle);
    },
  };
}

type Menu = {
  details: {
    result: AsyncResult.AsyncResult<ReadGitStatusResponse, unknown>;
    read: () => Promise<ReadGitStatusResponse>;
  };
  enableDetails: () => void;
  pull: GitMenuControls['pull'];
  notify: (notice: GitNotice) => void;
};

export function useGitMenu(
  scope: GitScope,
  context: ConnectionContext,
  menu: Menu & {
    refreshLook: () => Promise<ReadChangesResponse>;
    onLooked: (status: GitActionStatus) => void;
  },
) {
  const restoreAction = useGitAction(scope, 'stash-apply', context);
  const controls: GitMenuControls = {
    ...menu,
    details: {
      ...menu.details,
      read: () =>
        Effect.tryPromise({
          try: menu.details.read,
          catch: (cause) =>
            new Cause.UnknownError(cause, gitErrorMessage(cause)),
        }),
    },
    onProgress: () => undefined,
    onResult: menu.notify,
  };
  return {
    restoreDiscarded: (item: DiscardedItem) =>
      Effect.runFork(restoreDiscardedItem(controls, restoreAction, item)),
    lookAgain: () =>
      Effect.runPromise(
        refreshGitLook(
          Effect.tryPromise({
            try: menu.refreshLook,
            catch: (cause) =>
              new Cause.UnknownError(cause, gitErrorMessage(cause)),
          }),
          menu.onLooked,
        ),
      ),
  };
}
