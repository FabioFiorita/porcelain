import { SetReviewedFilesOptions } from '../ports/set-reviewed-files-options.ts';
import { Effect, Context, Layer, Clock, DateTime } from 'effect';
import {
  type SetReviewedFilesInput,
  type SetReviewedFilesResult,
} from '../models/set-reviewed-files.ts';
import { ReviewedFileStore } from '../ports/reviewed-file-store.ts';
import {
  evictedPaths,
  marksLimit,
  reviewedMarks,
  selectReviewedFiles,
} from '../rules/reviewed-marks.ts';

export class SetReviewedFilesService extends Context.Service<
  SetReviewedFilesService,
  {
    readonly execute: (
      input: SetReviewedFilesInput,
    ) => Effect.Effect<SetReviewedFilesResult>;
  }
>()('@porcelain/reviews/SetReviewedFilesService') {
  static readonly layer = Layer.effect(
    SetReviewedFilesService,
    Effect.gen(function* () {
      const reviewedFilesCapability = yield* ReviewedFileStore;
      const clockCapability = yield* Clock.Clock;
      const optionsCapability = yield* SetReviewedFilesOptions;

      return {
        execute: Effect.fn('SetReviewedFilesService.execute')(function* (
          input: SetReviewedFilesInput,
        ) {
          const { worktreeId, scope, branch } = input;
          const key = { worktreeId, scope, branch };
          const { marked, conflicts } = selectReviewedFiles(
            input.files,
            input.changes,
          );
          const evicted = evictedPaths(
            yield* reviewedFilesCapability.list(key),
            marked,
            marksLimit(optionsCapability, scope),
            new Set(input.changes.map((change) => change.path)),
          );
          yield* reviewedFilesCapability.remove({ ...key, paths: evicted });
          const reviewedAt = DateTime.formatIso(
            DateTime.makeUnsafe(yield* clockCapability.currentTimeMillis),
          );
          yield* reviewedFilesCapability.save({
            ...key,
            marks: marked.map((file) => ({
              ...file,
              reviewedAt,
              stale: false,
            })),
          });
          return {
            worktreeId,
            marks: reviewedMarks(yield* reviewedFilesCapability.list(key)),
            marked: marked.map((file) => file.path),
            conflicts,
            changed: marked.length > 0 || evicted.length > 0,
          };
        }),
      };
    }),
  );
}
