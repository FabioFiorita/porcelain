import { AsyncResult } from 'effect/reactivity';
import { useAtomSet } from '@effect/atom-react';
import { readChangeDiffWindow } from '@porcelain/client/changes';
import type {
  ChangesScope,
  ChangeSelection,
  ExpectedFile,
  DiffContent,
} from '@porcelain/client/changes/rules';
import { useShownRead } from '@/shared/query/shown-read';
import type { Connection } from '@/shared/workspace/connection';

export function useChangeDiffs(
  scope: ChangesScope,
  connection: Connection,
  statusToken: string,
  read: number,
  expectedFiles: readonly ExpectedFile[],
  selections: readonly ChangeSelection[],
) {
  const window = readChangeDiffWindow({
    scope,
    connection,
    statusToken,
    read,
    expectedFiles,
    selections,
  });
  const { result, recovery } = useShownRead(window);
  const recovering = recovery.pending;
  return {
    diffs: AsyncResult.isSuccess(result)
      ? result.value
      : new Map<string, DiffContent>(),
    pending: AsyncResult.isInitial(result) || recovering,
    recovering,
    failed: AsyncResult.isFailure(result),
    retry: useAtomSet(window),
  };
}
