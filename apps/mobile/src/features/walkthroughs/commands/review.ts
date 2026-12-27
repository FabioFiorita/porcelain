import { useState } from 'react';
import { useAtomSet } from '@effect/atom-react';
import { reviewedCommand } from '@porcelain/client/changes';
import {
  WORKTREE_RANGE,
  type ReviewableItem,
  type ReviewRange,
} from '@porcelain/client/changes/rules';
import {
  reviewProgress,
  type ReviewItems,
} from '@porcelain/client/walkthroughs/rules';
import { useWriteAllowed, useWritesBlocked } from '../../access';
import type { Workspace } from '../../projects/index';

function input(items: readonly ReviewableItem[], reviewed: boolean) {
  return reviewed
    ? { kind: 'mark' as const, entries: items }
    : { kind: 'unmark' as const, paths: items.map(({ path }) => path) };
}

export function useMarkFiles(workspace: Workspace, range: ReviewRange) {
  const { connection, scope } = workspace;
  const markBranch = useAtomSet(reviewedCommand({ connection, scope, range }));
  const markWorktree = useAtomSet(
    reviewedCommand({ connection, scope, range: WORKTREE_RANGE }),
  );
  const blocked = useWritesBlocked(connection.environmentId);
  const allowed = useWriteAllowed(connection.environmentId);
  const [failure, setFailure] = useState<string>();
  return {
    blocked,
    failure,
    toggle: (items: ReviewItems<ReviewableItem, ReviewableItem>) => {
      if (!allowed()) return;
      const reviewed = reviewProgress(items).left > 0;
      setFailure(undefined);
      for (const [entries, mark] of [
        [items.branch, markBranch],
        [items.worktree, markWorktree],
      ] as const)
        if (entries.length > 0)
          mark({
            ...input(entries, reviewed),
            settled: ({ refusal }) => {
              if (refusal) setFailure(refusal.description);
            },
          });
    },
  };
}
