import { Effect, Result } from 'effect';
import { Atom } from 'effect/reactivity';
import type {
  RuntimeConnection,
  WorktreeScope,
} from '../../../shared/api/connection.ts';
import { ReviewedFilesState, reviewedRuntime } from '../store/reviewed.ts';
import {
  bulkMarkPlan,
  bulkMarkReport,
  type BulkReviewReport,
  changeRefusal,
  completionRefusal,
  type ReviewedInput,
  type ReviewNotice,
  type ReviewRange,
} from '../rules/reviewed.ts';

export type ReviewedOutcome = {
  readonly report?: BulkReviewReport;
  readonly refusal: ReviewNotice | undefined;
};

export const reviewedCommand = Atom.family(
  ({
    connection,
    scope,
    range,
  }: {
    connection: RuntimeConnection;
    scope: WorktreeScope;
    range: ReviewRange;
  }) => {
    const base = range.kind === 'branch' ? range.base : undefined;
    const change = Effect.fn('Reviews.changeFiles')(function* (
      input: ReviewedInput,
    ) {
      const state = yield* ReviewedFilesState;
      if (input.kind === 'unmark') {
        yield* state.change(
          input.paths.map((path) => ({ path })),
          base,
        );
        return undefined;
      }
      const plan = bulkMarkPlan(input.entries);
      if (plan.files.length === 0) return plan.report;
      return bulkMarkReport(plan, yield* state.change(plan.files, base));
    });
    return reviewedRuntime({ connection, scope, range }).fn(
      Effect.fn('Reviews.reviewFiles')(function* ({
        settled,
        ...input
      }: ReviewedInput & { settled?: (outcome: ReviewedOutcome) => void }) {
        const state = yield* ReviewedFilesState;
        return yield* state.outlive(
          Effect.gen(function* () {
            const result = yield* Effect.result(
              change(input).pipe(
                Effect.provideService(ReviewedFilesState, state),
              ),
            );
            const outcome: ReviewedOutcome = Result.isFailure(result)
              ? { refusal: changeRefusal(result.failure) }
              : result.success
                ? {
                    report: result.success,
                    refusal: completionRefusal(result.success),
                  }
                : { refusal: undefined };
            settled?.(outcome);
            return outcome;
          }),
        );
      }),
    );
  },
);
