import { Effect } from 'effect';
import { Atom } from 'effect/reactivity';
import type { OrganizeBranchDiffRequest } from '@porcelain/contracts/changes';
import { porcelainClient } from '../../../shared/api/client.ts';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import { currentAnswerEffect } from '../../../shared/api/stale-answer.ts';

export const organizeBranchDiff = Atom.family(
  ({ connection, scope }: WorktreeSelection) =>
    clientRuntime(connection)
      .fn(
        Effect.fn('Changes.organizeBranchDiff')(function* (
          payload: OrganizeBranchDiffRequest,
        ) {
          const client = yield* porcelainClient(connection);
          const result = yield* client.request((api) =>
            api.changes.organizeBranchDiff({
              params: { worktreeId: scope.worktreeId },
              payload,
            }),
          );
          yield* currentAnswerEffect(connection);
          return result;
        }),
      )
      .pipe(Atom.keepAlive),
);
