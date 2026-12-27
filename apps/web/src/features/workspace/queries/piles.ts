import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  branchReviewRange,
  type BranchChangeItem,
  mergeBranchChanges,
  piledFiles,
  type PiledFile,
  type ReviewPile,
  type ReviewRange,
  reviewPiles,
  type ReviewScope,
} from '@porcelain/client/changes/rules';
import {
  useBranchEdits,
  type useBranchChanges,
} from '@/features/changes/index';
import type { ConnectionContext } from '@/shared/workspace/connection';
import { useReviewedMarks } from './reviewed';

type Branch = AsyncResult.AsyncResult.Success<
  ReturnType<typeof useBranchChanges>['result']
>;

export type SortedBranch = {
  range: ReviewRange;
  files: readonly PiledFile[];
  piles: readonly ReviewPile[];
};

export function useSortedBranch(
  scope: ReviewScope,
  context: ConnectionContext,
  base: string | undefined,
  branch: Branch,
  enabled = true,
): {
  items: readonly BranchChangeItem[];
  sorted: SortedBranch | undefined;
  failed: boolean;
  refresh: () => void;
} {
  const range = branchReviewRange(branch);
  const items = mergeBranchChanges(
    branch.files,
    useReviewedMarks(scope, context, range),
  );
  const { result, refresh } = useBranchEdits(
    scope,
    context.connection,
    base,
    enabled,
  );
  const edits = Option.getOrUndefined(AsyncResult.value(result));
  const files = edits && piledFiles(items, edits.files);
  return {
    items,
    sorted: files && { range, files, piles: reviewPiles(files) },
    failed: edits === undefined && AsyncResult.isFailure(result),
    refresh,
  };
}
