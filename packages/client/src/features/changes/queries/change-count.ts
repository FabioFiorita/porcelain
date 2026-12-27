import { CHANGE_COUNTS_PER_REQUEST } from '@porcelain/contracts/shared';
import { Effect, Request, RequestResolver, Semaphore } from 'effect';
import { Atom } from 'effect/reactivity';
import { CHANGE_COUNT_GATHER_MS } from '../../../config/limits.ts';
import { requestApi } from '../../../shared/api/client.ts';
import type {
  RuntimeConnection,
  WorktreeSelection,
} from '../../../shared/api/connection.ts';
import { RequestError } from '../../../shared/api/request-error.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import { currentAnswerEffect } from '../../../shared/api/stale-answer.ts';
import { retainRead, worktreeRead } from '../../../shared/api/worktree-read.ts';

const requestCounts = Effect.fn('Changes.requestCounts')(function* (
  connection: RuntimeConnection,
  worktreeIds: readonly string[],
) {
  const answer = yield* requestApi(connection, (api) =>
    api.changes.readChangeCounts({ query: { worktreeIds } }),
  );
  yield* currentAnswerEffect(
    connection,
    answer.environmentId === connection.environmentId,
  );
  return new Map(
    answer.counts.map((entry) => [entry.worktreeId, entry.changedFiles]),
  );
});

type CountsRequest = ReturnType<typeof requestCounts>;

class ChangeCount extends Request.TaggedClass('ChangeCount')<
  { readonly worktreeId: string },
  number,
  Effect.Error<CountsRequest> | RequestError,
  Effect.Services<CountsRequest>
> {}

const changeCounts = Atom.family((connection: RuntimeConnection) => {
  const turn = Semaphore.makeUnsafe(1);
  return RequestResolver.make<ChangeCount>(
    Effect.fn('Changes.readCounts')(function* (entries) {
      const counts = yield* requestCounts(connection, [
        ...new Set(entries.map(({ request }) => request.worktreeId)),
      ]).pipe(turn.withPermit, Effect.provideContext(entries[0].context));
      for (const entry of entries) {
        const count = counts.get(entry.request.worktreeId);
        yield* count === undefined
          ? Request.fail(
              entry,
              new RequestError({
                status: 422,
                message: 'The changed files could not be counted',
                code: undefined,
              }),
            )
          : Request.succeed(entry, count);
      }
    }),
  ).pipe(
    RequestResolver.setDelayEffect(
      Effect.andThen(
        Effect.sleep(CHANGE_COUNT_GATHER_MS),
        turn.withPermit(Effect.void),
      ),
    ),
    RequestResolver.batchN(CHANGE_COUNTS_PER_REQUEST),
  );
});

export const readChangeCount = Atom.family(
  ({ connection, scope }: WorktreeSelection) =>
    worktreeRead(
      connection,
      scope,
      ['change-count'],
      Effect.request(
        new ChangeCount({ worktreeId: scope.worktreeId }),
        changeCounts(connection),
      ),
      clientRuntime(connection),
    ).pipe(retainRead),
);
