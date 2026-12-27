import {
  pullRequestPage,
  pullRequestBaseOf,
  readProjectPullRequest,
} from '@porcelain/client/projects';
import { pullRequestCheckout } from '@porcelain/client/projects/rules';
import type { ChangesScope } from '@porcelain/client/changes/rules';
import { useBranchChanges, useReviewOverview } from '@/features/changes/index';
import { useInventory } from '@/features/projects/index';
import { useState } from 'react';
import { useAtomRefresh, useAtomValue } from '@effect/atom-react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import type { Connection } from '@/shared/workspace/connection';
export function usePullRequestPage(
  connection: Connection,
  projectId: string,
  number: number,
) {
  const target = { connection, projectId, number };
  return {
    ...useAtomValue(pullRequestPage(target)),
    refresh: useAtomRefresh(readProjectPullRequest(target)),
  };
}

export function usePullRequestCheckout(
  connection: Connection,
  projectId: string,
  number: number,
) {
  const { pull } = usePullRequestPage(connection, projectId, number);
  const inventory = useInventory(connection);
  if (!pull) return undefined;
  return pullRequestCheckout(inventory.projects, projectId, pull);
}

export function usePullRequestBase(
  scope: ChangesScope,
  connection: Connection,
) {
  const branch = Option.getOrUndefined(
    AsyncResult.value(useReviewOverview(scope, connection)),
  )?.branch?.name;
  return useAtomValue(
    pullRequestBaseOf({
      connection,
      projectId: scope.projectId,
      branch: branch ?? undefined,
    }),
  );
}

export function useComparedPullRequestBase(
  scope: ChangesScope,
  connection: Connection,
  comparing: boolean,
) {
  const base = usePullRequestBase(scope, connection);
  const [learntLater] = useState(base === undefined);
  const { result } = useBranchChanges(
    comparing && learntLater && base !== undefined ? scope : undefined,
    connection,
    base,
  );
  return comparing && learntLater && AsyncResult.isInitial(result)
    ? undefined
    : base;
}
