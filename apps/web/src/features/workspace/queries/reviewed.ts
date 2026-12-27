import { readReviewedFiles } from '@porcelain/client/changes';
import { useAtomMount, useAtomValue } from '@effect/atom-react';
import { Option } from 'effect';
import { Atom, AsyncResult } from 'effect/reactivity';
import { useBranchChanges } from '@/features/changes/index';
import {
  useConfirmedRead,
  useSettledRead,
} from '@/shared/query/confirmed-read';
import {
  branchReviewRange,
  type ChangeList,
  mergeBranchChanges,
  mergeReviewChanges,
  type ReviewScope,
} from '@porcelain/client/changes/rules';
import {
  type ReviewRange,
  WORKTREE_RANGE,
} from '@porcelain/client/changes/rules';
import { type ConnectionContext } from '@/shared/workspace/connection';

export function useReviewedMarks(
  scope: ReviewScope,
  context: ConnectionContext,
  range: ReviewRange = WORKTREE_RANGE,
) {
  return useConfirmedRead(
    readReviewedFiles({ scope, connection: context.connection, range }),
  ).value;
}

export function usePrefetchReviewed(
  scope: ReviewScope,
  context: ConnectionContext,
  range: ReviewRange = WORKTREE_RANGE,
) {
  useAtomMount(
    readReviewedFiles({ scope, connection: context.connection, range }),
  );
}

export function useSettledReviewed(
  scope: ReviewScope,
  context: ConnectionContext,
) {
  return useSettledRead(
    readReviewedFiles({
      scope,
      connection: context.connection,
      range: WORKTREE_RANGE,
    }),
  );
}

export function useReviewChangeItems(
  scope: ReviewScope,
  context: ConnectionContext,
  changes: ChangeList,
  paths?: readonly string[],
) {
  return mergeReviewChanges(changes, useReviewedMarks(scope, context), paths);
}

const noMarks = Atom.make(
  AsyncResult.initial<Atom.Success<ReturnType<typeof readReviewedFiles>>>(),
);

export function useFilesLeft(
  scope: ReviewScope,
  { connection }: ConnectionContext,
  base: string | undefined,
) {
  const branch = Option.getOrUndefined(
    AsyncResult.value(useBranchChanges(scope, connection, base).result),
  );
  const marks = Option.getOrUndefined(
    AsyncResult.value(
      useAtomValue(
        branch?.base
          ? readReviewedFiles({
              scope,
              connection,
              range: branchReviewRange(branch),
            })
          : noMarks,
      ),
    ),
  );
  return branch && marks
    ? mergeBranchChanges(branch.files, marks).filter(
        ({ reviewStatus }) => reviewStatus !== 'reviewed',
      ).length
    : undefined;
}
