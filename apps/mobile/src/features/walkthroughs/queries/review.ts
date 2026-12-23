import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  mergeBranchChanges,
  mergeReviewChanges,
  WORKTREE_RANGE,
} from '@porcelain/client/changes/rules';
import {
  closingFiles,
  reviewCodeSections,
  reviewItemsIn,
  reviewProgress,
  uncoveredPaths,
  walkthroughCodeScopes,
  type WalkthroughContent,
} from '@porcelain/client/walkthroughs/rules';
import type { Workspace } from '../../projects/index';
import {
  reviewRange,
  useReviewMarks,
  useReviewSnapshot,
} from '../../workspace/index';

const BRANCH = { kind: 'branch' } as const;
const WORKTREE = { kind: 'worktree' } as const;

export function useGuideReview(
  workspace: Workspace,
  content: WalkthroughContent,
) {
  const branchRead = useReviewSnapshot(workspace, BRANCH);
  const branch = Option.getOrUndefined(AsyncResult.value(branchRead.result));
  const worktree = Option.getOrUndefined(
    AsyncResult.value(useReviewSnapshot(workspace, WORKTREE).result),
  );
  const branchMarks = Option.getOrUndefined(
    AsyncResult.value(useReviewMarks(workspace, branch).result),
  );
  const worktreeMarks = Option.getOrUndefined(
    AsyncResult.value(useReviewMarks(workspace, worktree).result),
  );
  const files = {
    branch: branch?.kind === 'branch' ? branch.answer.files : [],
    worktree: worktree?.kind === 'worktree' ? worktree.answer.changes : [],
  };
  const items = {
    branch: branchMarks ? mergeBranchChanges(files.branch, branchMarks) : [],
    worktree:
      worktree?.kind === 'worktree' && worktreeMarks
        ? mergeReviewChanges(worktree.answer, worktreeMarks)
        : [],
  };
  const sections = reviewCodeSections({ content, ...files });
  const closing = closingFiles(sections.steps).map((code) =>
    reviewItemsIn(items, code),
  );
  const steps = closing.map(reviewProgress);
  return {
    range: branch ? reviewRange(branch) : WORKTREE_RANGE,
    closing,
    steps,
    progress: reviewProgress(items),
    outside: uncoveredPaths(sections.outside, branch !== undefined),
    of: (path: string) =>
      reviewItemsIn(items, walkthroughCodeScopes({ ...files, only: [path] })),
    isDone: (step: number, read: readonly number[]) => {
      const files = steps[step - 1];
      return files && files.total > 0 ? files.left === 0 : read.includes(step);
    },
  };
}

export type GuideReview = ReturnType<typeof useGuideReview>;
