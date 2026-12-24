import { Clock, Context, DateTime, Effect, Layer } from 'effect';
import { AuthenticateDeviceOptions, DeviceStore } from '../ports/device.ts';
import { deviceUsable } from '../rules/device-activity.ts';

export class ListPushTokensService extends Context.Service<
  ListPushTokensService,
  { readonly execute: () => Effect.Effect<readonly string[]> }
>()('@porcelain/access/ListPushTokensService') {
  static readonly layer = Layer.effect(
    ListPushTokensService,
    Effect.gen(function* () {
      const devices = yield* DeviceStore;
      const clock = yield* Clock.Clock;
      const options = yield* AuthenticateDeviceOptions;

      return {
        execute: Effect.fn('ListPushTokensService.execute')(
          function* (): Effect.fn.Return<readonly string[]> {
            const now = DateTime.formatIso(
              DateTime.makeUnsafe(yield* clock.currentTimeMillis),
            );
            return (yield* devices.list()).flatMap((device) =>
              device.pushToken !== undefined &&
              deviceUsable(device, now, options.unusedLifetimeMs)
                ? [device.pushToken]
                : [],
            );
          },
        ),
      };
    }),
  );
}
