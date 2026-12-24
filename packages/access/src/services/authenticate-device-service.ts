import {
  AuthenticateDeviceOptions,
  DeviceSightingStore,
  DeviceStore,
} from '../ports/device.ts';
import { Effect, Context, Layer, Clock, DateTime } from 'effect';
import type {
  AuthenticateDeviceInput,
  AuthenticateDeviceResult,
} from '../models/device.ts';
import { parseCredential, secretMatches } from '../rules/credential.ts';
import {
  deviceLapsed,
  deviceRevoked,
  deviceUsable,
  sightingDue,
  sighted,
} from '../rules/device-activity.ts';

export class AuthenticateDeviceService extends Context.Service<
  AuthenticateDeviceService,
  {
    readonly execute: (
      input: AuthenticateDeviceInput,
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
          input: AuthenticateDeviceInput,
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
          if (device.route !== input.route)
            return { kind: 'refused', ended: 'other-way-in' };
          const now = DateTime.formatIso(
            DateTime.makeUnsafe(yield* clock.currentTimeMillis),
          );
          if (deviceLapsed(device, now, options.unusedLifetimeMs))
            return { kind: 'refused', ended: 'unused' };
          if (!deviceUsable(device, now, options.unusedLifetimeMs))
            return { kind: 'refused' };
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
