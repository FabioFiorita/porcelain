import { Effect, Context, Layer } from 'effect';
import { DiffNotOrganizedError } from '../errors/diff-not-organized-error.ts';
import {
  type OrganizeBranchInput,
  type OrganizedDiff,
} from '../models/diff-organization.ts';
import {
  DiffOrganizer,
  OrganizeBranchOptions,
} from '../ports/diff-organizer.ts';
import {
  knownGroups,
  knownWithoutReading,
  organizedGroups,
  organizeEvidence,
} from '../rules/organize-diff.ts';

export class OrganizeDiffService extends Context.Service<
  OrganizeDiffService,
  {
    readonly execute: (
      input: OrganizeBranchInput,
    ) => Effect.Effect<OrganizedDiff, DiffNotOrganizedError>;
  }
>()('@porcelain/changes/OrganizeDiffService') {
  static readonly layer = Layer.effect(
    OrganizeDiffService,
    Effect.gen(function* () {
      const organizer = yield* DiffOrganizer;
      const options = yield* OrganizeBranchOptions;

      return {
        execute: Effect.fn('OrganizeDiffService.execute')(function* ({
          headOid,
          mergeBaseOid,
          files,
          model,
          profileModels,
        }: OrganizeBranchInput) {
          if (
            profileModels
              ? !profileModels.some(({ id }) => id === model)
              : model.split(':').length !== 2
          )
            return yield* new DiffNotOrganizedError({
              reason: 'unsupported-model',
            });
          const unread = files.filter((file) => !knownWithoutReading(file));
          if (unread.length > options.maxFiles)
            return yield* new DiffNotOrganizedError({
              reason: 'too-many-files',
            });
          const sorted =
            unread.length === 0
              ? []
              : organizedGroups(
                  yield* organizer.organize({
                    model,
                    files: unread.length,
                    evidence: organizeEvidence(
                      unread,
                      options.maxEvidenceBytes,
                    ),
                  }),
                  unread,
                );
          return {
            headOid,
            mergeBaseOid,
            groups: [...sorted, ...knownGroups(files)],
          };
        }),
      };
    }),
  );
}
