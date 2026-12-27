import { useAtom, useAtomSet, useAtomValue } from '@effect/atom-react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  checkWalkthroughClaims,
  readWalkthroughOverview,
  removeWalkthroughOverview,
} from '@porcelain/client/walkthroughs';
import type { ReviewScope } from '@porcelain/client/changes/rules';
import type { ConnectionContext } from '@/shared/workspace/connection';
import { mergeNotes, mergeOpenRows } from '../store';

const selected = (scope: ReviewScope, { connection }: ConnectionContext) => ({
  connection,
  scope: { projectId: scope.projectId, worktreeId: scope.worktreeId },
});

export function useMergeReview(scope: ReviewScope, context: ConnectionContext) {
  const result = useAtomValue(
    readWalkthroughOverview(selected(scope, context)),
  );
  return {
    review: Option.getOrUndefined(AsyncResult.value(result))?.claims,
    pending: AsyncResult.isInitial(result),
  };
}

export function useAgentCommand(
  scope: ReviewScope,
  context: ConnectionContext,
) {
  const result = useAtomValue(
    readWalkthroughOverview(selected(scope, context)),
  );
  return {
    command:
      Option.getOrUndefined(AsyncResult.value(result))?.command ?? 'porcelain',
    pending: AsyncResult.isInitial(result),
  };
}

export function useCheckClaims(scope: ReviewScope, context: ConnectionContext) {
  const command = checkWalkthroughClaims(selected(scope, context));
  const result = useAtomValue(command);
  const check = useAtomSet(command);
  return { waiting: result.waiting, check: () => check() };
}

export function useRemoveClaims(
  scope: ReviewScope,
  context: ConnectionContext,
) {
  const command = removeWalkthroughOverview({
    ...selected(scope, context),
    part: 'claims',
  });
  const { waiting } = useAtomValue(command);
  const remove = useAtomSet(command);
  return { waiting, remove: () => remove() };
}

export function useMergeNotes(worktreeId: string, branch: string | undefined) {
  const [notes, setNotes] = useAtom(
    mergeNotes(JSON.stringify([worktreeId, branch ?? ''])),
  );
  return {
    notes,
    write: (step: string, note: string) =>
      setNotes((current) => ({ ...current, [step]: note })),
  };
}

export function useOpenRows(worktreeId: string, step: string, first?: string) {
  const [rows, setRows] = useAtom(
    mergeOpenRows(JSON.stringify([worktreeId, step])),
  );
  const open = rows ?? new Set(first === undefined ? [] : [first]);
  return {
    isOpen: (row: string) => open.has(row),
    toggle: (row: string) => {
      const next = new Set(open);
      if (!next.delete(row)) next.add(row);
      setRows(next);
    },
  };
}

export type OpenRows = ReturnType<typeof useOpenRows>;
