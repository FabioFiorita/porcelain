import type { ListReviewedFilesResponse } from '@porcelain/contracts/changes';
import { REVIEWED_FILE_MARKS } from '@porcelain/contracts/shared';
import {
  Cause,
  Context,
  DateTime,
  Effect,
  Fiber,
  Layer,
  Option,
  Result,
} from 'effect';
import { Atom } from 'effect/reactivity';
import {
  type ConnectionError,
  unansweredError,
} from '../../../shared/api/connection-error.ts';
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
  inChunks,
  reviewedSurface,
  type RefusedMark,
  type ReviewedChange,
  reviewedReadRange,
  type ReviewedReadRange,
} from '../rules/reviewed.ts';

type ReviewedRequests = PorcelainApi['reviewedFiles'];
type ReviewedFailure =
  | Effect.Error<ReturnType<ReviewedRequests['listReviewedFiles']>>
  | RequestError;
type ReviewedWriteFailure =
  | Effect.Error<
      ReturnType<ReviewedRequests['setReviewedFiles' | 'removeReviewedFiles']>
    >
  | RequestError
  | ConnectionError;
type SendingChanges = {
  readonly paths: readonly string[];
  readonly answer: Effect.Effect<
    ListReviewedFilesResponse & { readonly conflicts: readonly RefusedMark[] },
    ReviewedWriteFailure
  >;
};
type Unsent = ReviewedChange & { readonly base: string | undefined };
type Outcome =
  | { readonly kind: 'refused'; readonly refusal: RefusedMark }
  | { readonly kind: 'failed'; readonly error: ReviewedWriteFailure };

type ReviewedResource = ConfirmedResource<
  ListReviewedFilesResponse,
  ReviewedFailure
>;

export class ReviewedFilesState extends Context.Service<
  ReviewedFilesState,
  {
    readonly stream: ReviewedResource['stream'];
    readonly change: (
      changes: readonly ReviewedChange[],
      base: string | undefined,
    ) => Effect.Effect<
      readonly RefusedMark[],
      ReviewedWriteFailure | WriteNotSentError
    >;
    readonly outlive: <A, E>(work: Effect.Effect<A, E>) => Effect.Effect<A, E>;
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
        const params = { worktreeId: scope.worktreeId };
        const unsent = new Map<string, Unsent>();
        const outcomes = new WeakMap<Unsent, Outcome>();
        const settle = (change: Unsent, outcome: Outcome) => {
          if (!unsent.has(change.path)) outcomes.set(change, outcome);
        };
        const mark = (
          files: { path: string; fingerprint: string }[],
          base: string | undefined,
        ) =>
          client.request((api) =>
            api.reviewedFiles.setReviewedFiles({
              params,
              payload:
                range.kind === 'branch'
                  ? { files, scope: 'branch', base: base ?? '' }
                  : { files },
            }),
          );
        const unmark = (paths: string[]) =>
          client
            .request((api) =>
              api.reviewedFiles.removeReviewedFiles({
                params,
                payload:
                  range.kind === 'branch'
                    ? { paths, scope: 'branch', branch: range.branch }
                    : { paths },
              }),
            )
            .pipe(Effect.map((answer) => ({ ...answer, conflicts: [] })));
        const send = Effect.fn('Reviews.sendChanges')(function* (
          base: string | undefined,
        ) {
          const changes = new Map(
            [...unsent].filter(([, change]) => change.base === base),
          );
          const waiting = new Map(changes);
          for (const path of changes.keys()) unsent.delete(path);
          const marks = [...changes.values()].flatMap((change) =>
            change.fingerprint
              ? [{ path: change.path, fingerprint: change.fingerprint }]
              : [],
          );
          const removals = [...changes.values()].flatMap((change) =>
            change.fingerprint ? [] : [change.path],
          );
          const requests: SendingChanges[] = [
            ...inChunks(marks, REVIEWED_FILE_MARKS).map((files) => ({
              paths: files.map((file) => file.path),
              answer: mark(files, base),
            })),
            ...inChunks(removals, REVIEWED_FILE_MARKS).map((paths) => ({
              paths,
              answer: unmark(paths),
            })),
          ];
          let confirmed = Option.none<ListReviewedFilesResponse>();
          for (const request of requests) {
            const result = yield* request.answer.pipe(
              Effect.catchCause((cause) =>
                Cause.hasInterruptsOnly(cause) && !connection.isClosed()
                  ? Effect.fail(unansweredError())
                  : Effect.failCause(cause),
              ),
              Effect.tap((answer) =>
                currentAnswerEffect(
                  connection,
                  answer.worktreeId === scope.worktreeId,
                ),
              ),
              Effect.result,
            );
            if (Result.isFailure(result)) {
              for (const change of waiting.values())
                settle(change, { kind: 'failed', error: result.failure });
              break;
            }
            const { worktreeId, marks: saved, conflicts } = result.success;
            confirmed = Option.some({ worktreeId, marks: saved });
            for (const path of request.paths) waiting.delete(path);
            for (const refusal of conflicts) {
              const change = changes.get(refusal.path);
              if (change) settle(change, { kind: 'refused', refusal });
            }
          }
          return confirmed;
        });
        return {
          stream: state.stream,
          outlive: (work) =>
            work.pipe(
              Effect.forkIn(connection.scope, { startImmediately: true }),
              Effect.flatMap(Fiber.join),
            ),
          change: Effect.fn('Reviews.change')(function* (changes, base) {
            const reviewedAt = DateTime.formatIso(yield* DateTime.now);
            const own = changes.map((change) => ({ ...change, base }));
            for (const change of own) unsent.set(change.path, change);
            yield* state
              .confirm(
                Effect.suspend(() => send(base)),
                (_, confirmed) => confirmed,
                (confirmed) =>
                  applyReviewedIntents(confirmed, [{ changes, reviewedAt }]),
              )
              .pipe(
                Effect.onError(() =>
                  Effect.sync(() => {
                    for (const change of own)
                      if (unsent.get(change.path) === change)
                        unsent.delete(change.path);
                  }),
                ),
              );
            const refused: RefusedMark[] = [];
            for (const change of own) {
              const outcome = outcomes.get(change);
              if (outcome?.kind === 'failed')
                return yield* Effect.fail(outcome.error);
              if (outcome) refused.push(outcome.refusal);
            }
            return refused;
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
