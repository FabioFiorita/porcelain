import {
  readProjectPullRequest,
  readProjectPullRequests,
} from '@porcelain/client/projects';
import {
  pullRequestBase,
  pullRequestCheckout,
} from '@porcelain/client/projects/rules';
import type { ChangesScope } from '@porcelain/client/changes/rules';
import { useReviewOverview } from '@/features/changes/index';
import { useInventory } from '@/features/projects/index';
import { useAtomValue } from '@effect/atom-react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import type { Connection } from '@/shared/workspace/connection';
export function usePullRequestCheckout(
  connection: Connection,
  projectId: string,
  number: number,
) {
  const value = Option.getOrUndefined(
    AsyncResult.value(
      useAtomValue(readProjectPullRequest({ connection, projectId, number })),
    ),
  );
  const inventory = useInventory(connection);
  if (value?.kind !== 'available') return undefined;
  return pullRequestCheckout(
    inventory.projects,
    projectId,
    value.pullRequest.headBranch,
  );
}

export function usePullRequestBase(
  scope: ChangesScope,
  connection: Connection,
) {
  const branch = Option.getOrUndefined(
    AsyncResult.value(useReviewOverview(scope, connection)),
  )?.branch?.name;
  const pulls = Option.getOrUndefined(
    AsyncResult.value(
      useAtomValue(
        readProjectPullRequests({ connection, projectId: scope.projectId }),
      ),
    ),
  );
  return pullRequestBase(
    pulls?.kind === 'available' ? pulls.pullRequests : undefined,
    branch ?? undefined,
  );
}
