import { Effect, Context, Layer } from 'effect';
import { type ReadBranchPatchesInput } from '../models/branch-edits.ts';
import { type OrganizeBranchInput } from '../models/diff-organization.ts';
import { describeEdits } from '../rules/describe-edits.ts';
import { ReadBranchPatchesService } from './read-branch-patches-service.ts';

type Read = ReturnType<
  Context.Service.Shape<typeof ReadBranchPatchesService>['execute']
>;

export class CaptureOrganizableDiffService extends Context.Service<
  CaptureOrganizableDiffService,
  {
    readonly execute: (
      input: ReadBranchPatchesInput,
    ) => Effect.Effect<
      Pick<OrganizeBranchInput, 'headOid' | 'mergeBaseOid' | 'files'>,
      Effect.Error<Read>,
      Effect.Services<Read>
    >;
  }
>()('@porcelain/changes/CaptureOrganizableDiffService') {
  static readonly layer = Layer.effect(
    CaptureOrganizableDiffService,
    Effect.gen(function* () {
      const readBranchPatchesCapability = yield* ReadBranchPatchesService;

      return {
        execute: Effect.fn('CaptureOrganizableDiffService.execute')(function* (
          input: ReadBranchPatchesInput,
        ) {
          const { files, ...range } =
            yield* readBranchPatchesCapability.execute(input);
          const edits = describeEdits(files);
          return {
            ...range,
            files: files.map(({ path, oldPath, status, content }) => ({
              path,
              oldPath,
              status,
              content,
              edit: edits.get(path) ?? ('edited' as const),
            })),
          };
        }),
      };
    }),
  );
}
