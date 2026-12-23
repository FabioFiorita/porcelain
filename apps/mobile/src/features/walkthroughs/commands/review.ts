import { useAtom } from '@effect/atom-react';
import { Option } from 'effect';
import { AsyncResult, type Atom } from 'effect/reactivity';
import {
  reviewedCommandFailure,
  reviewedCommands,
} from '@porcelain/client/changes';
import {
  completionRefusal,
  reviewErrorMessage,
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

type BulkResult = Atom.Type<ReturnType<typeof reviewedCommands>['bulk']>;

function input(items: readonly ReviewableItem[], reviewed: boolean) {
  return reviewed
    ? { kind: 'mark' as const, entries: items }
    : { kind: 'unmark' as const, paths: items.map(({ path }) => path) };
}

function refusal(result: BulkResult) {
  const done = Option.getOrUndefined(AsyncResult.value(result));
  return done?.kind === 'mark' ? completionRefusal(done.report) : undefined;
}

export function useMarkFiles(workspace: Workspace, range: ReviewRange) {
  const { connection, scope } = workspace;
  const [branch, markBranch] = useAtom(
    reviewedCommands({ connection, scope, range }).bulk,
  );
  const [worktree, markWorktree] = useAtom(
    reviewedCommands({ connection, scope, range: WORKTREE_RANGE }).bulk,
  );
  const blocked = useWritesBlocked(connection.environmentId);
  const allowed = useWriteAllowed(connection.environmentId);
  const error = reviewedCommandFailure(branch, worktree);
  const refused = refusal(branch) ?? refusal(worktree);
  const pending = branch.waiting || worktree.waiting;
  return {
    disabled: pending || blocked,
    blocked,
    failure:
      error === undefined ? refused?.description : reviewErrorMessage(error),
    toggle: (items: ReviewItems<ReviewableItem, ReviewableItem>) => {
      if (pending || !allowed()) return;
      const reviewed = reviewProgress(items).left > 0;
      if (items.branch.length > 0) markBranch(input(items.branch, reviewed));
      if (items.worktree.length > 0)
        markWorktree(input(items.worktree, reviewed));
    },
  };
}
