import { ListCommitModelsUseCaseOptions } from '../../ports/list-commit-models-use-case-options.ts';
import { ReadCommitProfileModelsService } from '@porcelain/walkthroughs/services';
import { Effect, Context, Layer } from 'effect';
import {
  type ListCommitModelsQuery,
  type ListCommitModelsResponse,
} from '@porcelain/contracts/git-actions';
import { ListCommitModelsService } from '@porcelain/git-actions/services';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Lanes } from '../../runtime/lanes.ts';

export class ListCommitModelsUseCase extends Context.Service<
  ListCommitModelsUseCase,
  {
    readonly execute: (
      input: ListCommitModelsQuery,
    ) => Effect.Effect<ListCommitModelsResponse>;
  }
>()('@porcelain/server/ListCommitModelsUseCase') {
  static readonly layer = Layer.effect(
    ListCommitModelsUseCase,
    Effect.gen(function* () {
      const listCommitModelsCapability = yield* ListCommitModelsService;
      const keys = yield* LaneKeys;
      const writers = yield* ReadCommitProfileModelsService;
      const lanesCapability = yield* Lanes;
      const optionsCapability = yield* ListCommitModelsUseCaseOptions;

      return {
        execute: Effect.fn('ListCommitModelsUseCase.execute')(function* ({
          projectId,
        }: ListCommitModelsQuery): Effect.fn.Return<ListCommitModelsResponse> {
          if (projectId) {
            const profileModels = yield* lanesCapability.run(
              keys.walkthroughs(),
              'read',
              () => writers.execute(projectId),
            );
            if (profileModels !== undefined) return profileModels;
          }
          return yield* lanesCapability.unqueued(
            () => listCommitModelsCapability.execute(),
            optionsCapability,
          );
        }),
      };
    }),
  );
}
