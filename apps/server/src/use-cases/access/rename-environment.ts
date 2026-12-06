import { Context, Effect, Layer } from 'effect';
import { type SharingManagementRequiredError } from '@porcelain/access/errors';
import {
  AuthorizeSharingService,
  RenameEnvironmentService,
} from '@porcelain/access/services';
import {
  type RenameEnvironmentInput,
  type RenameEnvironmentResponse,
} from '@porcelain/contracts/access';
import { EventPublisher } from '../../ports/event-publisher.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Lanes } from '../../runtime/lanes.ts';

export class RenameEnvironmentUseCase extends Context.Service<
  RenameEnvironmentUseCase,
  {
    readonly execute: (
      input: RenameEnvironmentInput,
    ) => Effect.Effect<
      RenameEnvironmentResponse,
      SharingManagementRequiredError
    >;
  }
>()('@porcelain/server/RenameEnvironmentUseCase') {
  static readonly layer = Layer.effect(
    RenameEnvironmentUseCase,
    Effect.gen(function* () {
      const authorizeSharing = yield* AuthorizeSharingService;
      const renameEnvironmentCapability = yield* RenameEnvironmentService;
      const lanesCapability = yield* Lanes;
      const laneKeysCapability = yield* LaneKeys;
      const eventsCapability = yield* EventPublisher;

      return {
        execute: Effect.fn('RenameEnvironmentUseCase.execute')(function* (
          input: RenameEnvironmentInput,
        ): Effect.fn.Return<
          RenameEnvironmentResponse,
          SharingManagementRequiredError
        > {
          return yield* lanesCapability.transaction(
            laneKeysCapability.access(),
            () => authorizeSharing.execute(input),
            () =>
              Effect.uninterruptible(
                renameEnvironmentCapability.execute({
                  name: input.name ?? undefined,
                }),
              ),
            () => eventsCapability.inventoryChanged(),
          );
        }),
      };
    }),
  );
}
