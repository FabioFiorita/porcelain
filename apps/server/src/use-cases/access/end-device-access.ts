import { Context, Effect, Layer } from 'effect';
import type {
  AuthenticatedDevice,
  EndDeviceAccessInput,
} from '@porcelain/access/models';
import {
  AuthenticateDeviceService,
  RevokeDeviceService,
} from '@porcelain/access/services';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Lanes } from '../../runtime/lanes.ts';

export class EndDeviceAccessUseCase extends Context.Service<
  EndDeviceAccessUseCase,
  {
    readonly execute: (
      input: EndDeviceAccessInput,
    ) => Effect.Effect<AuthenticatedDevice | undefined, never>;
  }
>()('@porcelain/server/EndDeviceAccessUseCase') {
  static readonly layer = Layer.effect(
    EndDeviceAccessUseCase,
    Effect.gen(function* () {
      const authenticateDeviceCapability = yield* AuthenticateDeviceService;
      const revokeDeviceCapability = yield* RevokeDeviceService;
      const lanesCapability = yield* Lanes;
      const laneKeysCapability = yield* LaneKeys;

      return {
        execute: Effect.fn('EndDeviceAccessUseCase.execute')(function* (
          input: EndDeviceAccessInput,
        ): Effect.fn.Return<AuthenticatedDevice | undefined, never> {
          return yield* lanesCapability.run(
            laneKeysCapability.access(),
            'write',
            () =>
              Effect.gen(function* () {
                const device = yield* authenticateDeviceCapability.execute({
                  credential: input.credential,
                  route: 'any',
                });
                if (device.kind === 'refused') return undefined;
                yield* revokeDeviceCapability.execute({
                  id: device.deviceId,
                  links: 'kept',
                });
                return { deviceId: device.deviceId };
              }),
          );
        }),
      };
    }),
  );
}
