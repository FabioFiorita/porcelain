import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  requestWalkthrough,
  walkthroughStart,
} from '@porcelain/client/walkthroughs';
import type { WalkthroughRun } from '@porcelain/client/walkthroughs/rules';
import type { ReviewScope } from '@porcelain/client/changes/rules';
import type { StartWalkthroughRequest } from '@porcelain/contracts/walkthroughs';
import type { ConnectionContext } from '@/shared/workspace/connection';
import { useReviewOverview } from '@/features/changes/index';

export function useStartWalkthrough(
  scope: ReviewScope,
  context: ConnectionContext,
  base: string | undefined,
  displayedRun: WalkthroughRun | undefined,
  writer?: StartWalkthroughRequest['writer'],
) {
  const overview = Option.getOrUndefined(
    AsyncResult.value(useReviewOverview(scope, context.connection)),
  );
  const target = {
    connection: context.connection,
    scope: { projectId: scope.projectId, worktreeId: scope.worktreeId },
    branch: overview?.branch?.name ?? displayedRun?.branch,
  };
  const start = useAtomSet(requestWalkthrough(target));
  return {
    ...useAtomValue(walkthroughStart(target)),
    start: () => start({ displayedRun, base, writer }),
  };
}
