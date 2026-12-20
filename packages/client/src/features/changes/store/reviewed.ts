import type { ListReviewedFilesResponse } from '@porcelain/contracts/changes';
import { Context, DateTime, Effect, Layer, Option } from 'effect';
import { Atom } from 'effect/reactivity';
import type { ConnectionError } from '../../../shared/api/connection-error.ts';
import type { WriteNotSentError } from '../../../shared/api/write-queue.ts';
import {
  porcelainClient,
  type PorcelainApi,
} from '../../../shared/api/client.ts';
import {
  confirmedResource,
  type ConfirmedResource,
} from '../../../shared/api/confirmed-resource.ts';
import type {
  RuntimeConnection,
  WorktreeScope,
} from '../../../shared/api/connection.ts';
import type { RequestError } from '../../../shared/api/request-error.ts';
import { queryKeys } from '../../../shared/api/query-keys.ts';
import { currentAnswerEffect } from '../../../shared/api/stale-answer.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import {
  applyReviewedIntents,
  reviewedSurface,
  type ReviewedChange,
  reviewedReadRange,
  type ReviewedReadRange,
} from '../rules/reviewed.ts';

type ReviewedFailure =
  | Effect.Error<ReturnType<PorcelainApi['reviewedFiles']['listReviewedFiles']>>
  | RequestError;
type ReviewedResource = ConfirmedResource<
  ListReviewedFilesResponse,
  ReviewedFailure
>;

export class ReviewedFilesState extends Context.Service<
  ReviewedFilesState,
  {
    readonly stream: ReviewedResource['stream'];
    readonly confirm: <A extends ListReviewedFilesResponse, E, R>(
      changes: readonly ReviewedChange[],
      operation: Effect.Effect<A, E, R>,
    ) => Effect.Effect<A, E | ConnectionError | WriteNotSentError, R>;
  }
>()('@porcelain/client/ReviewedFilesState') {
  static layer(
    connection: RuntimeConnection,
    scope: WorktreeScope,
    range: ReviewedReadRange,
  ) {
    return Layer.effect(
      ReviewedFilesState,
      Effect.gen(function* () {
        const client = yield* porcelainClient(connection);
        const surface = reviewedSurface(range);
        const state = yield* confirmedResource(
          connection,
          queryKeys.reviewSurface(connection.environmentId, scope, surface),
          Effect.gen(function* () {
            const answer = yield* client.request((api) =>
              api.reviewedFiles.listReviewedFiles({
                params: { worktreeId: scope.worktreeId },
                query:
                  range.kind === 'branch'
                    ? { scope: 'branch', branch: range.branch }
                    : {},
              }),
            );
            yield* currentAnswerEffect(
              connection,
              answer.worktreeId === scope.worktreeId,
            );
            return answer;
          }),
          Option.none(),
          queryKeys.worktreeReads(connection, scope, surface),
        );
        return {
          stream: state.stream,
          confirm: <A extends ListReviewedFilesResponse, E, R>(
            changes: readonly ReviewedChange[],
            operation: Effect.Effect<A, E, R>,
          ) =>
            Effect.gen(function* () {
              const intent = {
                changes,
                reviewedAt: DateTime.formatIso(yield* DateTime.now),
              };
              return yield* state.confirm(
                operation.pipe(
                  Effect.tap((answer) =>
                    currentAnswerEffect(
                      connection,
                      answer.worktreeId === scope.worktreeId,
                    ),
                  ),
                ),
                (_, answer) =>
                  Option.some({
                    worktreeId: answer.worktreeId,
                    marks: answer.marks,
                  }),
                (confirmed) => applyReviewedIntents(confirmed, [intent]),
              );
            }),
        };
      }),
    );
  }
}
const runtimes = Atom.family(
  ({
    connection,
    scope,
    range,
  }: {
    connection: RuntimeConnection;
    scope: WorktreeScope;
    range: ReviewedReadRange;
  }) =>
    connection.atoms((get) =>
      Layer.provideMerge(
        ReviewedFilesState.layer(connection, scope, range),
        get(clientRuntime(connection).layer),
      ),
    ),
);
export function reviewedRuntime(input: {
  connection: RuntimeConnection;
  scope: WorktreeScope;
  range: ReviewedReadRange;
}) {
  return runtimes({ ...input, range: reviewedReadRange(input.range) });
}
