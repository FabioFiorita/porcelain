import { Effect, Context, Layer } from 'effect';
import {
  CaptureOrganizableDiffService,
  OrganizeDiffService,
} from '@porcelain/changes/services';
import { type DiffNotOrganizedError } from '@porcelain/changes/errors';
import { ReadCommitProfileModelsService } from '@porcelain/walkthroughs/services';
import {
  type OrganizeBranchDiffRequest,
  type OrganizeBranchDiffResponse,
} from '@porcelain/contracts/changes';
import { type WorktreeParams } from '@porcelain/contracts/shared';
import { OrganizeBranchDiffUseCaseOptions } from '../../ports/organize-branch-diff-use-case-options.ts';
import { type WorktreeAccessFailure } from '../../ports/worktree-access-failure.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Lanes } from '../../runtime/lanes.ts';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';

export class OrganizeBranchDiffUseCase extends Context.Service<
  OrganizeBranchDiffUseCase,
  {
    readonly execute: (
      input: WorktreeParams & OrganizeBranchDiffRequest,
    ) => Effect.Effect<
      OrganizeBranchDiffResponse,
      | WorktreeAccessFailure
      | DiffNotOrganizedError
      | Effect.Error<
          ReturnType<
            Context.Service.Shape<
              typeof CaptureOrganizableDiffService
            >['execute']
          >
        >
    >;
  }
>()('@porcelain/server/OrganizeBranchDiffUseCase') {
  static readonly layer = Layer.effect(
    OrganizeBranchDiffUseCase,
    Effect.gen(function* () {
      const accessCapability = yield* WorktreeAccess;
      const captureCapability = yield* CaptureOrganizableDiffService;
      const organizeCapability = yield* OrganizeDiffService;
      const writers = yield* ReadCommitProfileModelsService;
      const keys = yield* LaneKeys;
      const lanesCapability = yield* Lanes;
      const optionsCapability = yield* OrganizeBranchDiffUseCaseOptions;

      return {
        execute: Effect.fn('OrganizeBranchDiffUseCase.execute')(function* ({
          worktreeId,
          base,
          model,
        }: WorktreeParams & OrganizeBranchDiffRequest) {
          const { capture, projectId } = yield* accessCapability.read(
            worktreeId,
            (worktree) =>
              captureCapability.execute({ worktreeId, base }).pipe(
                Effect.map((capture) => ({
                  capture,
                  projectId: worktree.projectId,
                })),
              ),
          );
          const profileModels = yield* lanesCapability.run(
            keys.walkthroughs(),
            'read',
            () => writers.execute(projectId),
          );
          const organized = yield* lanesCapability.unqueued(
            () =>
              organizeCapability.execute({ ...capture, model, profileModels }),
            optionsCapability,
          );
          return { worktreeId, ...organized };
        }),
      };
    }),
  );
}
