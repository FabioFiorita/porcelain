import { Effect, Context, Layer, Clock, DateTime } from 'effect';
import type { ListAccessInput, ListAccessResult } from '../models/pairing.ts';
import { AuthenticateDeviceOptions, DeviceStore } from '../ports/device.ts';
import { PairingGrantStore } from '../ports/pairing.ts';
import { deviceLapsed, deviceRevoked } from '../rules/device-activity.ts';
import { pairingGrantPending } from '../rules/pairing-grant.ts';

export class ListAccessService extends Context.Service<
  ListAccessService,
  {
    readonly execute: (
      input?: ListAccessInput,
    ) => Effect.Effect<ListAccessResult, never>;
  }
>()('@porcelain/access/ListAccessService') {
  static readonly layer = Layer.effect(
    ListAccessService,
    Effect.gen(function* () {
      const pairingGrants = yield* PairingGrantStore;
      const devices = yield* DeviceStore;
      const clock = yield* Clock.Clock;
      const options = yield* AuthenticateDeviceOptions;

      return {
        execute: Effect.fn('ListAccessService.execute')(function* (
          input?: ListAccessInput,
        ): Effect.fn.Return<ListAccessResult, never> {
          const now = DateTime.formatIso(
            DateTime.makeUnsafe(yield* clock.currentTimeMillis),
          );
          return {
            grants: (yield* pairingGrants.list())
              .filter((grant) => pairingGrantPending(grant, now))
              .map(
                ({
                  id,
                  label,
                  addresses,
                  createdAt,
                  expiresAt,
                  trusted,
                  canManageSharing,
                }) => ({
                  id,
                  label,
                  addresses,
                  createdAt,
                  expiresAt,
                  trusted: trusted === true,
                  canManageSharing: canManageSharing === true,
                }),
              ),
            devices: (yield* devices.list())
              .filter((device) => !deviceRevoked(device))
              .map((device) => ({
                ...device,
                lapsed: deviceLapsed(device, now, options.unusedLifetimeMs),
              }))
              .map(
                ({
                  id,
                  label,
                  platform,
                  createdAt,
                  lastSeenAt,
                  lastSeenAddress,
                  route,
                  routeInferred,
                  trusted,
                  canEditWaysIn,
                  canManageSharing,
                  lapsed,
                }) => ({
                  id,
                  label,
                  platform,
                  createdAt,
                  lastSeenAt,
                  ...(lastSeenAddress === undefined ? {} : { lastSeenAddress }),
                  route,
                  ...(routeInferred === true ? { routeInferred } : {}),
                  trusted: trusted === true,
                  canManageSharing: canManageSharing === true,
                  canEditWaysIn: canEditWaysIn === true,
                  ...(id === input?.viewerDeviceId ? { current: true } : {}),
                  ...(lapsed ? { lapsed } : {}),
                }),
              ),
          };
        }),
      };
    }),
  );
}
