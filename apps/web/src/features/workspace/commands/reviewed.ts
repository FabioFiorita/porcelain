import { useWorkspaceWriteBlock } from '@/shared/workspace/connection';
import { useAtomSet } from '@effect/atom-react';
import { reviewedCommand } from '@porcelain/client/changes';
import {
  markAllPlan,
  type ReviewableItem,
  type ReviewNotice,
  type ReviewRange,
  type ReviewScope,
  reviewToggle,
  type ReviewToggleTarget,
  WORKTREE_RANGE,
} from '@porcelain/client/changes/rules';
import type { ConnectionContext } from '@/shared/workspace/connection';

export function useReviewFiles(
  scope: ReviewScope,
  context: ConnectionContext,
  range: ReviewRange = WORKTREE_RANGE,
) {
  return useAtomSet(
    reviewedCommand({ scope, connection: context.connection, range }),
  );
}

export function useToggleReviewed(
  scope: ReviewScope,
  context: ConnectionContext,
  notify: (notice: ReviewNotice) => void,
  range: ReviewRange = WORKTREE_RANGE,
) {
  const writeBlock = useWorkspaceWriteBlock(context);
  const review = useReviewFiles(scope, context, range);
  return {
    writeBlock,
    toggle: (target: ReviewToggleTarget | undefined) => {
      const input = writeBlock || !target ? undefined : reviewToggle(target);
      if (!input) return;
      review({
        ...input,
        settled: ({ refusal }) => {
          if (refusal) notify(refusal);
        },
      });
    },
  };
}

export function useToggleStepReviewed(
  scope: ReviewScope,
  context: ConnectionContext,
  range: ReviewRange,
  branch: readonly ReviewableItem[],
  worktree: readonly ReviewableItem[],
  notify: (notice: ReviewNotice) => void,
) {
  const writeBlock = useWorkspaceWriteBlock(context);
  const groups = [
    { entries: branch, review: useReviewFiles(scope, context, range) },
    { entries: worktree, review: useReviewFiles(scope, context) },
  ].map((group) => ({ ...group, plan: markAllPlan(group.entries) }));
  const entries = [...branch, ...worktree];
  const reviewed =
    entries.length > 0 &&
    entries.every((entry) => entry.reviewStatus === 'reviewed');
  const disabled =
    Boolean(writeBlock) || groups.every(({ plan }) => plan.blocked);
  const toggle = () => {
    if (disabled) return;
    const told = new Set<string>();
    for (const { entries, plan, review } of groups) {
      if (entries.length === 0) continue;
      review({
        ...(reviewed
          ? { kind: 'unmark', paths: plan.reviewedPaths }
          : { kind: 'mark', entries }),
        settled: ({ refusal }) => {
          if (!refusal || told.has(refusal.description)) return;
          told.add(refusal.description);
          notify(refusal);
        },
      });
    }
  };

  return { reviewed, disabled, toggle, writeBlock };
}
