import { testClock } from '@porcelain/kernel/test-kit';
import {
  AuthenticateDeviceOptions,
  PairingGrantStore,
  DeviceStore,
} from '@porcelain/access/ports';
import { Effect, Clock } from 'effect';
import { describe, expect, it } from 'vite-plus/test';
import type {
  StoredDevice,
  StoredPairingGrant,
} from '@porcelain/access/models';
import { InMemoryDeviceStore } from '../../spec/fakes/in-memory-device-store.ts';
import { InMemoryPairingGrantStore } from '../../spec/fakes/in-memory-pairing-grant-store.ts';
import { ListAccessService } from './list-access-service.ts';

function grant(
  id: string,
  extra: Partial<StoredPairingGrant> = {},
): StoredPairingGrant {
  return {
    id,
    label: `Grant ${id}`,
    addresses: ['http://192.168.1.20:4173'],
    createdAt: `2026-09-23T10:00:0${id}.000Z`,
    expiresAt: '2026-09-23T10:15:00.000Z',
    secretHash: 'grant-hash',
    ...extra,
  };
}

function device(id: string, extra: Partial<StoredDevice> = {}): StoredDevice {
  return {
    id,
    label: `Device ${id}`,
    platform: 'iOS',
    createdAt: `2026-09-2${id}T10:00:00.000Z`,
    lastSeenAt: '2026-09-23T09:00:00.000Z',
    route: 'lan',
    secretHash: 'device-hash',
    ...extra,
  };
}

async function setup() {
  const devices = new InMemoryDeviceStore();
  const grants = new InMemoryPairingGrantStore(devices);
  const service = Effect.runSync(
    ListAccessService.pipe(
      Effect.provide(ListAccessService.layer),
      Effect.provideService(PairingGrantStore, grants),
      Effect.provideService(DeviceStore, devices),
      Effect.provideService(AuthenticateDeviceOptions, {
        unusedLifetimeMs: 90 * 24 * 60 * 60 * 1000,
      }),
      Effect.provideService(
        Clock.Clock,
        await testClock('2026-09-23T10:05:00.000Z'),
      ),
    ),
  );
  return { devices, grants, service };
}

describe('ListAccessService', () => {
  it('lists only grants that can still be redeemed, oldest first, without their secrets', async () => {
    const { grants, service } = await setup();
    await Effect.runPromise(
      grants.add({
        grants: [
          grant('5'),
          grant('2', { redeemedAt: '2026-09-23T10:01:00.000Z' }),
          grant('3', { revokedAt: '2026-09-23T10:01:00.000Z' }),
          grant('4', { expiresAt: '2026-09-23T10:05:00.000Z' }),
          grant('1'),
        ],
      }),
    );

    expect(Effect.runSync(service.execute()).grants).toEqual([
      {
        id: '1',
        label: 'Grant 1',
        addresses: ['http://192.168.1.20:4173'],
        createdAt: '2026-09-23T10:00:01.000Z',
        expiresAt: '2026-09-23T10:15:00.000Z',
        trusted: false,
        canManageSharing: false,
      },
      {
        id: '5',
        label: 'Grant 5',
        addresses: ['http://192.168.1.20:4173'],
        createdAt: '2026-09-23T10:00:05.000Z',
        expiresAt: '2026-09-23T10:15:00.000Z',
        trusted: false,
        canManageSharing: false,
      },
    ]);
  });

  it('lists paired devices that are not revoked, oldest first, without their secrets', async () => {
    const { devices, service } = await setup();
    devices.add(
      device('2', { lastSeenAddress: '100.64.0.9', route: 'tailnet' }),
    );
    devices.add(device('1'));
    devices.add(device('3', { revokedAt: '2026-09-23T08:00:00.000Z' }));

    expect(Effect.runSync(service.execute()).devices).toEqual([
      {
        id: '1',
        label: 'Device 1',
        platform: 'iOS',
        createdAt: '2026-09-21T10:00:00.000Z',
        lastSeenAt: '2026-09-23T09:00:00.000Z',
        route: 'lan',
        trusted: false,
        canManageSharing: false,
        canEditWaysIn: false,
      },
      {
        id: '2',
        label: 'Device 2',
        platform: 'iOS',
        createdAt: '2026-09-22T10:00:00.000Z',
        lastSeenAt: '2026-09-23T09:00:00.000Z',
        lastSeenAddress: '100.64.0.9',
        route: 'tailnet',
        trusted: false,
        canManageSharing: false,
        canEditWaysIn: false,
      },
    ]);
  });

  it('says which devices had their route inferred from where they were last seen', async () => {
    const { devices, service } = await setup();
    devices.add(device('1', { routeInferred: true }));
    devices.add(device('2', { routeInferred: false }));

    expect(
      Effect.runSync(service.execute()).devices.map(
        ({ id, routeInferred }) => ({ id, routeInferred }),
      ),
    ).toEqual([
      { id: '1', routeInferred: true },
      { id: '2', routeInferred: undefined },
    ]);
  });

  it('says which devices and which pending links the owner trusts', async () => {
    const { devices, grants, service } = await setup();
    devices.add(device('1', { trusted: true }));
    devices.add(device('2'));
    await Effect.runPromise(
      grants.add({ grants: [grant('1', { trusted: true }), grant('2')] }),
    );

    const listing = Effect.runSync(service.execute());
    expect(listing.devices.map(({ id, trusted }) => ({ id, trusted }))).toEqual(
      [
        { id: '1', trusted: true },
        { id: '2', trusted: false },
      ],
    );
    expect(listing.grants.map(({ id, trusted }) => ({ id, trusted }))).toEqual([
      { id: '1', trusted: true },
      { id: '2', trusted: false },
    ]);
  });

  it('marks a device left unused for its whole lifetime as ended', async () => {
    const { devices, service } = await setup();
    devices.add(device('1', { lastSeenAt: '2026-06-25T10:05:00.000Z' }));
    devices.add(device('2'));

    expect(
      Effect.runSync(service.execute()).devices.map(({ id, lapsed }) => ({
        id,
        lapsed,
      })),
    ).toEqual([
      { id: '1', lapsed: true },
      { id: '2', lapsed: undefined },
    ]);
  });

  it('marks the device that asks as the current one and no other', async () => {
    const { devices, service } = await setup();
    devices.add(device('1'));
    devices.add(device('2'));

    expect(
      Effect.runSync(service.execute({ viewerDeviceId: '2' })).devices.map(
        ({ id, current }) => ({ id, current }),
      ),
    ).toEqual([
      { id: '1', current: undefined },
      { id: '2', current: true },
    ]);
  });
});
