import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import type { ReviewScope } from '@porcelain/client/changes/rules';
import {
  readWalkthroughOverview,
  readWalkthroughPage,
  removeWalkthroughOverview,
  worktreePull,
} from '@porcelain/client/walkthroughs';
import { useSettledRead } from '@/shared/query/confirmed-read';
import type { ConnectionContext } from '@/shared/workspace/connection';

const selected = (scope: ReviewScope, { connection }: ConnectionContext) => ({
  connection,
  scope: { projectId: scope.projectId, worktreeId: scope.worktreeId },
});

export function useWalkthroughOverview(
  scope: ReviewScope,
  context: ConnectionContext,
) {
  const selection = selected(scope, context);
  const result = useAtomValue(readWalkthroughOverview(selection));
  const pull = useAtomValue(worktreePull(selection));
  return {
    page: Option.getOrUndefined(AsyncResult.value(result))?.page,
    pull: pull.number,
    pending: AsyncResult.isInitial(result),
    pullPending: pull.pending,
  };
}

export function useSettledOverview(
  scope: ReviewScope,
  context: ConnectionContext,
) {
  return useSettledRead(readWalkthroughOverview(selected(scope, context)));
}

export function useAgentPage(
  scope: ReviewScope,
  context: ConnectionContext,
  pageId: string,
) {
  return useAtomValue(
    readWalkthroughPage({ ...selected(scope, context), pageId }),
  );
}

export function useRemovePage(scope: ReviewScope, context: ConnectionContext) {
  const command = removeWalkthroughOverview({
    ...selected(scope, context),
    part: 'page',
  });
  const { waiting } = useAtomValue(command);
  const remove = useAtomSet(command);
  return { waiting, remove: () => remove() };
}
