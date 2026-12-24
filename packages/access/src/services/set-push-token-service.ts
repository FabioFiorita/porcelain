import { Context, Effect, Layer } from 'effect';
import { DeviceViewerRequiredError } from '../errors/device-viewer-required-error.ts';
import type { SetPushTokenInput } from '../models/device.ts';
import { DeviceStore } from '../ports/device.ts';
import { deviceRevoked } from '../rules/device-activity.ts';

export class SetPushTokenService extends Context.Service<
  SetPushTokenService,
  {
    readonly execute: (
      input: SetPushTokenInput,
    ) => Effect.Effect<void, DeviceViewerRequiredError>;
  }
>()('@porcelain/access/SetPushTokenService') {
  static readonly layer = Layer.effect(
    SetPushTokenService,
    Effect.gen(function* () {
      const devices = yield* DeviceStore;

      return {
        execute: Effect.fn('SetPushTokenService.execute')(function* ({
          viewer,
          token,
        }: SetPushTokenInput): Effect.fn.Return<
          void,
          DeviceViewerRequiredError
        > {
          const device =
            viewer.kind === 'device'
              ? yield* devices.find({ deviceId: viewer.deviceId })
              : undefined;
          if (!device || deviceRevoked(device))
            return yield* Effect.fail(new DeviceViewerRequiredError());
          if (token !== null)
            for (const other of yield* devices.list())
              if (other.pushToken === token && other.id !== device.id)
                yield* devices.recordPushToken({
                  device: other,
                  token: undefined,
                });
          yield* devices.recordPushToken({
            device,
            token: token ?? undefined,
          });
        }),
      };
    }),
  );
}
