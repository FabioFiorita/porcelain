import { Context, Effect, Layer } from 'effect';
import { type SharingManagementRequiredError } from '@porcelain/access/errors';
import {
  AuthorizeSharingService,
  SetEnvironmentIconService,
} from '@porcelain/access/services';
import {
  type SetEnvironmentIconInput,
  type SetEnvironmentIconResponse,
} from '@porcelain/contracts/access';
import { EventPublisher } from '../../ports/event-publisher.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Lanes } from '../../runtime/lanes.ts';

export class SetEnvironmentIconUseCase extends Context.Service<
  SetEnvironmentIconUseCase,
  {
    readonly execute: (
      input: SetEnvironmentIconInput,
    ) => Effect.Effect<
      SetEnvironmentIconResponse,
      SharingManagementRequiredError
    >;
  }
>()('@porcelain/server/SetEnvironmentIconUseCase') {
  static readonly layer = Layer.effect(
    SetEnvironmentIconUseCase,
    Effect.gen(function* () {
      const authorizeSharing = yield* AuthorizeSharingService;
      const setEnvironmentIconCapability = yield* SetEnvironmentIconService;
      const lanesCapability = yield* Lanes;
      const laneKeysCapability = yield* LaneKeys;
      const eventsCapability = yield* EventPublisher;

      return {
        execute: Effect.fn('SetEnvironmentIconUseCase.execute')(function* (
          input: SetEnvironmentIconInput,
        ): Effect.fn.Return<
          SetEnvironmentIconResponse,
          SharingManagementRequiredError
        > {
          return yield* lanesCapability.transaction(
            laneKeysCapability.access(),
            () => authorizeSharing.execute(input),
            () =>
              Effect.uninterruptible(
                setEnvironmentIconCapability.execute({
                  icon: input.icon ?? undefined,
                }),
              ),
            () => eventsCapability.inventoryChanged(),
          );
        }),
      };
    }),
  );
}
