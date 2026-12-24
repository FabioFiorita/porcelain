import { Effect, Context, Layer, Clock, DateTime } from 'effect';
import type {
  RevokeDeviceInput,
  RevokeDeviceResult,
} from '../models/device.ts';
import { DeviceSightingStore, DeviceStore } from '../ports/device.ts';
import { PairingGrantStore } from '../ports/pairing.ts';
import { deviceRevoked } from '../rules/device-activity.ts';
import { pairingGrantRevocable } from '../rules/pairing-grant.ts';

export class RevokeDeviceService extends Context.Service<
  RevokeDeviceService,
  {
    readonly execute: (
      input: RevokeDeviceInput,
    ) => Effect.Effect<RevokeDeviceResult, never>;
  }
>()('@porcelain/access/RevokeDeviceService') {
  static readonly layer = Layer.effect(
    RevokeDeviceService,
    Effect.gen(function* () {
      const devices = yield* DeviceStore;
      const pairingGrants = yield* PairingGrantStore;
      const deviceSightings = yield* DeviceSightingStore;
      const clock = yield* Clock.Clock;

      return {
        execute: Effect.fn('RevokeDeviceService.execute')(function* (
          input: RevokeDeviceInput,
        ): Effect.fn.Return<RevokeDeviceResult, never> {
          const device = yield* devices.find({ deviceId: input.id });
          if (!device || deviceRevoked(device)) return { kind: 'not-revoked' };
          const revokedAt = DateTime.formatIso(
            DateTime.makeUnsafe(yield* clock.currentTimeMillis),
          );
          if (input.links === 'cancelled')
            for (const grant of yield* pairingGrants.list())
              if (pairingGrantRevocable(grant))
                yield* pairingGrants.markRevoked({ grant, revokedAt });
          yield* devices.markRevoked({ device, revokedAt });
          deviceSightings.remove({ deviceId: device.id });
          return { kind: 'revoked' };
        }),
      };
    }),
  );
}
