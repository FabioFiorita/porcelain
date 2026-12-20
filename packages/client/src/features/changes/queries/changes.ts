import {
  COMPACT_CHANGES_ACCEPT,
  type ReadChangesResponse,
} from '@porcelain/contracts/changes';
import { Effect } from 'effect';
import { Atom } from 'effect/reactivity';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { requestApi } from '../../../shared/api/client.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import { retainRead, worktreeRead } from '../../../shared/api/worktree-read.ts';
import { currentAnswerEffect } from '../../../shared/api/stale-answer.ts';
import {
  ChangedDiffRecovery,
  recoveryKey,
  recoveryRuntime,
} from '../store/recovery.ts';

export const readChangesSnapshot = Effect.fn('Changes.readSnapshot')(
  function* ({ connection, scope }: WorktreeSelection) {
    const answer = yield* requestApi(connection, (api) =>
      api.changes.readChanges({
        headers: { accept: COMPACT_CHANGES_ACCEPT },
        params: { worktreeId: scope.worktreeId },
      }),
    );
    yield* currentAnswerEffect(
      connection,
      answer.environmentId === connection.environmentId &&
        answer.worktreeId === scope.worktreeId,
    );
    return {
      ...answer,
      changes: answer.changes.map((file) => ({
        ...file,
        comparisons: file.comparisons.map((change) => {
          if (change.scope === 'untracked' || change.scope === 'unmerged')
            return change;
          return {
            ...change,
            oldPath: 'oldPath' in change ? change.oldPath : file.path,
            newPath: 'newPath' in change ? change.newPath : file.path,
            oldMode: change.oldMode ?? '100644',
            newMode: change.newMode ?? '100644',
            oldOid: change.oldOid,
            newOid: change.newOid,
            supported: change.supported ?? true,
          };
        }),
      })),
    } satisfies ReadChangesResponse;
  },
);

const readStampedChanges = Effect.fn('Changes.readStamped')(function* (
  selection: WorktreeSelection,
) {
  const answer = yield* readChangesSnapshot(selection);
  const recovery = yield* ChangedDiffRecovery;
  const read = yield* recovery.stamp(recoveryKey(selection.scope), {
    statusToken: answer.statusToken,
    fingerprints: new Map(
      answer.changes.map((change) => [change.path, change.fingerprint]),
    ),
  });
  return { ...answer, read };
});

export const readChanges = Atom.family((selection: WorktreeSelection) =>
  worktreeRead(
    selection.connection,
    selection.scope,
    ['changes'],
    readStampedChanges(selection),
    recoveryRuntime(selection.connection),
  ).pipe(retainRead),
);

export const readGitStatusSnapshot = Effect.fn('Changes.readGitStatusSnapshot')(
  function* ({ connection, scope }: WorktreeSelection) {
    const answer = yield* requestApi(connection, (api) =>
      api.changes.readGitStatus({ params: { worktreeId: scope.worktreeId } }),
    );
    yield* currentAnswerEffect(
      connection,
      answer.environmentId === connection.environmentId &&
        answer.worktreeId === scope.worktreeId,
    );
    return answer;
  },
);

export const readGitStatus = Atom.family((selection: WorktreeSelection) =>
  worktreeRead(
    selection.connection,
    selection.scope,
    ['git-status'],
    readGitStatusSnapshot(selection),
    clientRuntime(selection.connection),
  ).pipe(retainRead),
);
