import { Context, Effect, Layer } from 'effect';
import { type DeviceViewerRequiredError } from '@porcelain/access/errors';
import { SetPushTokenService } from '@porcelain/access/services';
import {
  type SetNotificationsInput,
  type SetNotificationsResponse,
} from '@porcelain/contracts/access';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Lanes } from '../../runtime/lanes.ts';

export class SetNotificationsUseCase extends Context.Service<
  SetNotificationsUseCase,
  {
    readonly execute: (
      input: SetNotificationsInput,
    ) => Effect.Effect<SetNotificationsResponse, DeviceViewerRequiredError>;
  }
>()('@porcelain/server/SetNotificationsUseCase') {
  static readonly layer = Layer.effect(
    SetNotificationsUseCase,
    Effect.gen(function* () {
      const setPushToken = yield* SetPushTokenService;
      const lanes = yield* Lanes;
      const keys = yield* LaneKeys;

      return {
        execute: Effect.fn('SetNotificationsUseCase.execute')(function* ({
          viewer,
          token,
        }: SetNotificationsInput): Effect.fn.Return<
          SetNotificationsResponse,
          DeviceViewerRequiredError
        > {
          yield* lanes.run(keys.access(), 'write', () =>
            setPushToken.execute({ viewer, token: token ?? undefined }),
          );
          return undefined;
        }),
      };
    }),
  );
}
