import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import {
  AuthenticateDeviceOptions,
  DeviceStore,
  PairingGrantStore,
} from '@porcelain/access/ports';
import type { StoredDevice } from '@porcelain/access/models';
import {
  ForgetPushTokensService,
  ListPushTokensService,
  ReadEnvironmentService,
  RevokeDeviceService,
  SetPushTokenService,
} from '@porcelain/access/services';
import { storageLayer } from '@porcelain/storage';
import { Effect, Layer, ManagedRuntime } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vite-plus/test';
import { cachedDeviceStoreLayer } from '../../adapters/access/cached-device-store.ts';
import { expoPushSenderLayer } from '../../adapters/access/expo-push-sender.ts';
import { inMemoryDeviceSightingStoreLayer } from '../../adapters/access/in-memory-device-sighting-store.ts';
import { EventPublisher } from '../../ports/event-publisher.ts';
import { LaneOptions } from '../../ports/lane-options.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Lanes } from '../../runtime/lanes.ts';
import { RecordingEventPublisher } from '../../../spec/fakes/recording-event-publisher.ts';
import { NotifyWalkthroughReadyUseCase } from './notify-walkthrough-ready.ts';
import { SetNotificationsUseCase } from './set-notifications.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const STILL_USED_AT = '2999-01-01T00:00:00.000Z';
const LAST_USED_LONG_AGO = '2026-01-01T00:00:00.000Z';
const projectId = 'project';
const worktreeId = 'worktree';
const tokenOf = (id: string) => `ExponentPushToken[${id}]`;

function device(id: string, at = STILL_USED_AT): StoredDevice {
  return {
    id,
    label: `Phone of ${id}`,
    platform: 'iOS',
    createdAt: at,
    lastSeenAt: at,
    route: 'lan',
    secretHash: `hash-${id}`,
  };
}

function recipientsOf(messages: unknown): string[] {
  return Array.isArray(messages)
    ? messages.flatMap((message: unknown) =>
        typeof message === 'object' &&
        message !== null &&
        'to' in message &&
        typeof message.to === 'string'
          ? [message.to]
          : [],
      )
    : [];
}

async function computer(devices: readonly StoredDevice[]) {
  const directory = mkdtempSync(join(temporaryRoot, 'porcelain-push-'));
  const requests: unknown[] = [];
  const unregistered = new Set<string>();
  const fetch: typeof globalThis.fetch = async (_, init) => {
    const messages: unknown = await new Response(init?.body).json();
    requests.push(messages);
    return Response.json({
      data: recipientsOf(messages).map((to) =>
        unregistered.has(to)
          ? { status: 'error', details: { error: 'DeviceNotRegistered' } }
          : { status: 'ok', id: 'ticket' },
      ),
    });
  };
  const storage = storageLayer(directory, { busyTimeoutMs: 5000 }).pipe(
    Layer.provide(NodeServices.layer),
  );
  const access = Layer.mergeAll(
    ForgetPushTokensService.layer,
    ListPushTokensService.layer,
    ReadEnvironmentService.layer,
    RevokeDeviceService.layer,
    SetPushTokenService.layer,
  ).pipe(
    Layer.provideMerge(cachedDeviceStoreLayer),
    Layer.provideMerge(storage),
    Layer.provide(inMemoryDeviceSightingStoreLayer),
    Layer.provide(
      Layer.succeed(AuthenticateDeviceOptions, {
        unusedLifetimeMs: 90 * DAY_MS,
      }),
    ),
  );
  const session = ManagedRuntime.make(
    Layer.mergeAll(
      NotifyWalkthroughReadyUseCase.layer,
      SetNotificationsUseCase.layer,
    ).pipe(
      Layer.provideMerge(access),
      Layer.provide(expoPushSenderLayer),
      Layer.provide(
        Layer.succeed(EventPublisher, new RecordingEventPublisher()),
      ),
      Layer.provide(FetchHttpClient.layer),
      Layer.provide(Layer.succeed(FetchHttpClient.Fetch, fetch)),
      Layer.provide(Lanes.layer),
      Layer.provide(LaneKeys.layer),
      Layer.provide(
        Layer.succeed(LaneOptions, {
          deadlineMs: () => 5000,
          readCapacity: 4,
          consistency: { execute: () => Effect.void },
        }),
      ),
    ),
  );
  onTestFinished(async () => {
    await session.dispose();
    rmSync(directory, { recursive: true, force: true });
  });
  for (const entry of devices)
    await session.runPromise(
      PairingGrantStore.use((grants) =>
        grants.redeem({
          grant: {
            id: `grant-${entry.id}`,
            label: entry.label,
            addresses: [],
            createdAt: entry.createdAt,
            expiresAt: entry.createdAt,
            secretHash: `grant-hash-${entry.id}`,
          },
          redeemedAt: entry.createdAt,
          device: entry,
        }),
      ),
    );
  const register = (id: string, token: string | null = tokenOf(id)) =>
    session.runPromise(
      SetNotificationsUseCase.use((notifications) =>
        notifications.execute({
          viewer: { kind: 'device', deviceId: id },
          token,
        }),
      ),
    );
  const notified = async () => {
    requests.length = 0;
    await session.runPromise(
      NotifyWalkthroughReadyUseCase.use((notify) =>
        notify.execute({ run: { id: 'run', projectId, worktreeId } }),
      ),
    );
    return [...requests];
  };
  return { session, register, notified, unregistered };
}

const recipients = (requests: readonly unknown[]) =>
  requests
    .flatMap(recipientsOf)
    .toSorted((left, right) => left.localeCompare(right));

it('sends each registered phone a generic text with nothing but the ids that open the Walkthrough', async () => {
  const { session, register, notified } = await computer([
    device('phone'),
    device('silent'),
  ]);
  await register('phone');
  const { environmentId } = await session.runPromise(
    ReadEnvironmentService.use((environment) => environment.execute()),
  );
  expect(await notified()).toStrictEqual([
    [
      {
        to: tokenOf('phone'),
        sound: 'default',
        priority: 'high',
        channelId: 'walkthroughs',
        title: 'A Walkthrough is ready',
        body: 'Tap to read it.',
        data: { environmentId, projectId, worktreeId },
      },
    ],
  ]);
});

it('stops notifying a phone that is revoked, turned off, unused for too long or gone from the push service', async () => {
  const { session, register, notified, unregistered } = await computer([
    device('kept'),
    device('revoked'),
    device('off'),
    device('unused', LAST_USED_LONG_AGO),
    device('uninstalled'),
  ]);
  for (const id of ['kept', 'revoked', 'off', 'unused', 'uninstalled'])
    await register(id);
  await session.runPromise(
    RevokeDeviceService.use((revoke) =>
      revoke.execute({ id: 'revoked', links: 'kept' }),
    ),
  );
  await register('off', null);
  unregistered.add(tokenOf('uninstalled'));
  expect(recipients(await notified())).toEqual([
    tokenOf('kept'),
    tokenOf('uninstalled'),
  ]);
  expect(recipients(await notified())).toEqual([tokenOf('kept')]);
  const stored = await session.runPromise(
    DeviceStore.use((devices) => devices.list()),
  );
  expect(
    stored
      .filter(({ pushToken }) => pushToken !== undefined)
      .map(({ id }) => id),
  ).toEqual(expect.arrayContaining(['kept', 'unused']));
  expect(stored.find(({ id }) => id === 'revoked')?.pushToken).toBeUndefined();
});

it('notifies a phone once after it is paired again', async () => {
  const { register, notified } = await computer([
    device('before'),
    device('after'),
  ]);
  await register('before', tokenOf('same-phone'));
  await register('after', tokenOf('same-phone'));
  expect(recipients(await notified())).toEqual([tokenOf('same-phone')]);
});
