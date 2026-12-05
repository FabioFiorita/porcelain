import { Effect, Context, Layer } from 'effect';
import { type ProjectNotFoundError } from '@porcelain/projects/errors';
import {
  CheckProjectService,
  MoveFilePreferencesService,
} from '@porcelain/projects/services';
import { EventPublisher } from '../../ports/event-publisher.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Lanes } from '../../runtime/lanes.ts';
import { type MoveFilePreferencesInput } from '@porcelain/projects/models';

export class MoveFilePreferencesUseCase extends Context.Service<
  MoveFilePreferencesUseCase,
  {
    readonly execute: (
      input: MoveFilePreferencesInput,
    ) => Effect.Effect<void, ProjectNotFoundError>;
  }
>()('@porcelain/server/MoveFilePreferencesUseCase') {
  static readonly layer = Layer.effect(
    MoveFilePreferencesUseCase,
    Effect.gen(function* () {
      const checkProjectCapability = yield* CheckProjectService;
      const moveFilePreferencesCapability = yield* MoveFilePreferencesService;
      const lanesCapability = yield* Lanes;
      const laneKeysCapability = yield* LaneKeys;
      const eventsCapability = yield* EventPublisher;

      return {
        execute: Effect.fn('MoveFilePreferencesUseCase.execute')(function* (
          input: MoveFilePreferencesInput,
        ): Effect.fn.Return<void, ProjectNotFoundError> {
          const project = yield* checkProjectCapability.execute({
            projectId: input.projectId,
          });
          const changed = yield* lanesCapability.run(
            laneKeysCapability.project(project),
            'write',
            () => moveFilePreferencesCapability.execute(input),
          );
          if (changed)
            yield* eventsCapability.projectChanged({
              projectId: input.projectId,
              change: 'preferences',
            });
        }),
      };
    }),
  );
}
