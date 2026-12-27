import {
  branchReviewRange,
  mergeBranchChanges,
  mergeReviewChanges,
} from '@porcelain/client/changes/rules';
import {
  closingFiles,
  reviewItemsIn,
  reviewProgress,
  type ReviewCode,
} from '@porcelain/client/walkthroughs/rules';
import {
  useReviewedMarks,
  useToggleStepReviewed,
  type ComparedBranch,
  type DocumentProps,
  type StepReviewScope,
} from '@/features/workspace/index';
import { notify } from '@/shared/views/notify';

export type FileReview = Omit<StepReviewScope, 'committed' | 'dirty'>;

export function fileReview(
  { scope, context }: DocumentProps,
  branch: ComparedBranch | undefined,
  changes: StepReviewScope['changes'],
): FileReview {
  return {
    scope,
    context,
    branchFiles: branch?.files ?? [],
    changes,
    range: branchReviewRange(branch),
  };
}

export function useGuideReview(
  review: FileReview,
  steps: readonly ReviewCode[],
  step: number,
) {
  const { scope, context, range, branchFiles, changes } = review;
  const items = {
    branch: mergeBranchChanges(
      branchFiles,
      useReviewedMarks(scope, context, range),
    ),
    worktree: mergeReviewChanges(changes, useReviewedMarks(scope, context)),
  };
  const closing = closingFiles(steps).map((code) => reviewItemsIn(items, code));
  const current = closing[step - 1] ?? { branch: [], worktree: [] };
  const { toggle, disabled, writeBlock } = useToggleStepReviewed(
    scope,
    context,
    range,
    current.branch,
    current.worktree,
    (notice) => notify(notice),
  );
  return {
    progress: reviewProgress(items),
    steps: closing.map(reviewProgress),
    toggle,
    disabled,
    writeBlock,
  };
}
