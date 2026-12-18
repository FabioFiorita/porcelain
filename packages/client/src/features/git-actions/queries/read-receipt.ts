import type { RuntimeConnection } from '../../../shared/api/connection.ts';
import { DateTime, Effect } from 'effect';
import { currentAnswerEffect } from '../../../shared/api/stale-answer.ts';
import { porcelainClient } from '../../../shared/api/client.ts';
import type { Operation, Receipt } from '../ports/operation-store.ts';

export function readGitReceipt(
  connection: RuntimeConnection,
  request: {
    projectId: string;
    worktreeId: string;
    requestId: string;
  },
) {
  return Effect.gen(function* () {
    const client = yield* porcelainClient(connection);
    const receipt = yield* client.request((api) =>
      api.gitActions.readGitActionReceipt({
        params: {
          worktreeId: request.worktreeId,
          requestId: request.requestId,
        },
      }),
    );
    yield* currentAnswerEffect(
      connection,
      receipt.projectId === request.projectId &&
        receipt.worktreeId === request.worktreeId &&
        receipt.requestId === request.requestId,
    );
    return receipt;
  });
}

export const forgottenGitReceipt = Effect.fn('GitActions.forgottenReceipt')(
  function* ({ requestId, projectId, worktreeId, request }: Operation) {
    const now = DateTime.formatIso(yield* DateTime.now);
    return {
      requestId,
      projectId,
      worktreeId,
      action: request.input.action,
      state: 'interrupted',
      reason: 'OUTCOME_UNKNOWN',
      message:
        'Porcelain lost track of this Git action. Check the repository before trying again.',
      progress: [],
      acceptedAt: now,
      finishedAt: now,
    } satisfies Receipt;
  },
);
