import {
  AuthenticateDeviceOptions,
  DeviceSightingStore,
  DeviceStore,
} from '../ports/device.ts';
import { Effect, Context, Layer, Clock, DateTime } from 'effect';
import type {
  AuthenticateDeviceResult,
  RecognizeDeviceInput,
} from '../models/device.ts';
import { parseCredential, secretMatches } from '../rules/credential.ts';
import {
  deviceLapsed,
  deviceRevoked,
  sightingDue,
  sighted,
} from '../rules/device-activity.ts';

export class AuthenticateDeviceService extends Context.Service<
  AuthenticateDeviceService,
  {
    readonly execute: (
      input: RecognizeDeviceInput,
    ) => Effect.Effect<AuthenticateDeviceResult, never>;
  }
>()('@porcelain/access/AuthenticateDeviceService') {
  static readonly layer = Layer.effect(
    AuthenticateDeviceService,
    Effect.gen(function* () {
      const devices = yield* DeviceStore;
      const deviceSightings = yield* DeviceSightingStore;
      const clock = yield* Clock.Clock;
      const options = yield* AuthenticateDeviceOptions;

      return {
        execute: Effect.fn('AuthenticateDeviceService.execute')(function* (
          input: RecognizeDeviceInput,
        ): Effect.fn.Return<AuthenticateDeviceResult, never> {
          const credential = parseCredential('pcd', input.credential);
          if (!credential) return { kind: 'refused' };
          const device =
            deviceSightings.find({ deviceId: credential.id }) ??
            (yield* devices.find({ deviceId: credential.id }));
          if (!device || !secretMatches(device.secretHash, credential.secret))
            return { kind: 'refused' };
          if (deviceRevoked(device))
            return { kind: 'refused', ended: 'revoked' };
          if (input.route !== 'any' && device.route !== input.route)
            return { kind: 'refused', ended: 'other-way-in' };
          const now = DateTime.formatIso(
            DateTime.makeUnsafe(yield* clock.currentTimeMillis),
          );
          if (deviceLapsed(device, now, options.unusedLifetimeMs))
            return { kind: 'refused', ended: 'unused' };
          if (sightingDue(device, now))
            deviceSightings.save({
              device: sighted(device, now, input.address),
            });
          return { kind: 'authenticated', deviceId: device.id };
        }),
      };
    }),
  );
}
