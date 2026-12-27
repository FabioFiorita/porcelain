import { Context, Effect, Layer } from 'effect';
import { DeviceStore } from '../ports/device.ts';

export class ForgetPushTokensService extends Context.Service<
  ForgetPushTokensService,
  { readonly execute: (tokens: readonly string[]) => Effect.Effect<void> }
>()('@porcelain/access/ForgetPushTokensService') {
  static readonly layer = Layer.effect(
    ForgetPushTokensService,
    Effect.gen(function* () {
      const devices = yield* DeviceStore;

      return {
        execute: Effect.fn('ForgetPushTokensService.execute')(function* (
          tokens: readonly string[],
        ) {
          for (const device of yield* devices.list())
            if (
              device.pushToken !== undefined &&
              tokens.includes(device.pushToken)
            )
              yield* devices.recordPushToken({ device, token: undefined });
        }),
      };
    }),
  );
}
