import { Context, Effect, Layer } from 'effect';
import type { SetReviewedFilesInput } from '../models/set-reviewed-files.ts';
import { ReviewedFileStore } from '../ports/reviewed-file-store.ts';
import { SetReviewedFilesOptions } from '../ports/set-reviewed-files-options.ts';
import { marksLimit, selectReviewedFiles } from '../rules/reviewed-marks.ts';

export class CheckReviewedFilesService extends Context.Service<
  CheckReviewedFilesService,
  {
    readonly execute: (input: SetReviewedFilesInput) => Effect.Effect<boolean>;
  }
>()('@porcelain/reviews/CheckReviewedFilesService') {
  static readonly layer = Layer.effect(
    CheckReviewedFilesService,
    Effect.gen(function* () {
      const reviewedFilesCapability = yield* ReviewedFileStore;
      const optionsCapability = yield* SetReviewedFilesOptions;

      return {
        execute: Effect.fn('CheckReviewedFilesService.execute')(function* ({
          worktreeId,
          scope,
          branch,
          files,
          changes,
        }: SetReviewedFilesInput) {
          if (selectReviewedFiles(files, changes).conflicts.length > 0)
            return false;
          const existing = yield* reviewedFilesCapability.list({
            worktreeId,
            scope,
            branch,
          });
          return (
            existing.length + files.length <=
            marksLimit(optionsCapability, scope)
          );
        }),
      };
    }),
  );
}
