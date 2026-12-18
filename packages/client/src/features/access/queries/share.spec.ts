import { it } from '@effect/vitest';
import { setRemoteAccess, startServiceUpdate } from '@porcelain/client/access';
import { ConnectionError } from '@porcelain/client/transport';
import { readRemoteAccessResponseSchema } from '@porcelain/contracts/access';
import { Clock, Effect, Fiber, Layer, Option, Schema, Stream } from 'effect';
import { AsyncResult, AtomRegistry } from 'effect/reactivity';
import { TestClock } from 'effect/testing';
import { expect } from 'vite-plus/test';
import { clientFixtures } from '../../../../spec/kit/client-fixture.ts';
import {
  checkServiceUpdate,
  readPairedAccess,
  readRemoteAccess,
  readServiceUpdate,
  serviceUpdateSnapshot,
} from './share.ts';

const fixture = clientFixtures('environment');

function pendingUntilAborted(signal: AbortSignal | null | undefined) {
  return new Promise<Response>((_resolve, reject) =>
    signal?.addEventListener('abort', () => reject(signal.reason), {
      once: true,
    }),
  );
}

const off = { enabled: false, status: { kind: 'off' as const } };
const remote = Schema.decodeUnknownSync(readRemoteAccessResponseSchema)({
  routes: { lan: off, tailnet: off, cloudflare: off },
  serviceUrl: 'http://127.0.0.1:4173',
  editing: { fingerprint: 'a'.repeat(64) },
});
const offered = {
  managed: true,
  version: '1.0.0',
  latest: '1.1.0',
  available: true,
  running: false,
  last: null,
  canUpdate: true,
};
const running = {
  ...offered,
  running: true,
  last: { from: '1.0.0', target: '1.1.0', stage: 'downloading', reason: null },
};
const updated = {
  ...offered,
  version: '1.1.0',
  available: false,
  last: { ...running.last, stage: 'updated' },
};

it('treats ways in and paired devices this device may not see as unavailable here, while preserving other HTTP failures', async () => {
  const denied = fixture(() =>
    Promise.resolve(new Response(null, { status: 403 })),
  );
  expect(
    await Effect.runPromise(
      AtomRegistry.getResult(
        denied.registry,
        readRemoteAccess(denied.connection),
      ),
    ),
  ).toBeNull();
  expect(
    await Effect.runPromise(
      AtomRegistry.getResult(
        denied.registry,
        readPairedAccess(denied.connection),
      ),
    ),
  ).toBeNull();
  const refused = fixture(() =>
    Promise.resolve(
      Response.json(
        {
          statusCode: 403,
          error: 'Forbidden',
          message:
            'An owner must let this device edit ways in on the computer that runs Porcelain before it can see or change them',
        },
        { status: 403 },
      ),
    ),
  );
  expect(
    await Effect.runPromise(
      AtomRegistry.getResult(
        refused.registry,
        readRemoteAccess(refused.connection),
      ),
    ),
  ).toBeNull();
  const failed = fixture(() =>
    Promise.resolve(new Response(null, { status: 503 })),
  );
  await expect(
    Effect.runPromise(
      AtomRegistry.getResult(
        failed.registry,
        readRemoteAccess(failed.connection),
      ),
    ),
  ).rejects.toMatchObject({ status: 503 });
});

it('reports an unreachable server as a connection failure for paired access', async () => {
  const paths: string[] = [];
  const failure = new TypeError('Network request failed');
  const { connection, registry } = fixture((path) => {
    paths.push(path);
    return Promise.reject(failure);
  });
  const error = await Effect.runPromise(
    Effect.flip(AtomRegistry.getResult(registry, readPairedAccess(connection))),
  );
  expect(error).toBeInstanceOf(ConnectionError);
  expect(error).toMatchObject({ cause: failure });
  expect(paths).toEqual(['/api/access']);
});

it.effect(
  'keeps polling an in-progress service update after a failed read, retains its progress, and stops when it settles',
  () =>
    Effect.gen(function* () {
      let reads = 0;
      const { connection, registry } = fixture(() => {
        reads += 1;
        return Promise.resolve(
          reads === 2
            ? new Response(null, { status: 503 })
            : Response.json(
                reads === 1
                  ? running
                  : reads === 3
                    ? { ...updated, version: '1.0.0' }
                    : updated,
              ),
        );
      });
      connection.atoms.addGlobalLayer(
        Layer.succeed(Clock.Clock, yield* Clock.Clock),
      );
      const atom = readServiceUpdate(connection);
      registry.mount(atom);
      yield* AtomRegistry.getResult(registry, atom);
      yield* TestClock.adjust(1000);
      const failed = registry.get(atom);
      expect(AsyncResult.isFailure(failed)).toBe(true);
      expect(Option.getOrUndefined(AsyncResult.value(failed))).toMatchObject({
        running: true,
        last: { stage: 'downloading' },
      });
      yield* TestClock.adjust(1000);
      expect(
        Option.getOrUndefined(AsyncResult.value(registry.get(atom))),
      ).toMatchObject({
        version: '1.0.0',
        last: { stage: 'updated' },
      });
      yield* TestClock.adjust(1000);
      expect(
        Option.getOrUndefined(AsyncResult.value(registry.get(atom))),
      ).toMatchObject({
        running: false,
        version: '1.1.0',
        last: { stage: 'updated' },
      });
      yield* TestClock.adjust(3000);
      expect(reads).toBe(4);
    }),
);

it.effect(
  'never overlaps polling reads, and unmounting cancels the active request',
  () =>
    Effect.gen(function* () {
      let reads = 0;
      let activeSignal: AbortSignal | null | undefined;
      const { connection, registry } = fixture((_path, init) => {
        reads += 1;
        if (reads === 1) return Promise.resolve(Response.json(running));
        activeSignal = init?.signal;
        return pendingUntilAborted(init?.signal);
      });
      connection.atoms.addGlobalLayer(
        Layer.succeed(Clock.Clock, yield* Clock.Clock),
      );
      const atom = readServiceUpdate(connection);
      const unmount = registry.mount(atom);
      yield* AtomRegistry.getResult(registry, atom);
      yield* TestClock.adjust(4000);
      expect(reads).toBe(2);
      expect(activeSignal?.aborted).toBe(false);
      unmount();
      yield* TestClock.adjust(0);
      expect(activeSignal?.aborted).toBe(true);
      yield* TestClock.adjust(3000);
      expect(reads).toBe(2);
    }),
);

it('asks the computer for a new answer only when a person checks for updates, also after leaving and returning', async () => {
  const requests: string[] = [];
  const { connection, registry } = fixture((path) => {
    requests.push(path);
    return Promise.resolve(Response.json(offered));
  });
  const atom = readServiceUpdate(connection);
  const leave = registry.mount(atom);
  await expect.poll(() => requests).toHaveLength(1);
  registry.set(checkServiceUpdate(connection), undefined);
  await expect.poll(() => requests).toHaveLength(2);
  registry.refresh(atom);
  await expect.poll(() => requests).toHaveLength(3);
  leave();
  await expect.poll(() => registry.getNodes().has(atom)).toBe(false);
  registry.mount(atom);
  await expect.poll(() => requests).toHaveLength(4);
  expect(requests).toEqual([
    '/api/service/update',
    '/api/service/update?refresh=true',
    '/api/service/update',
    '/api/service/update',
  ]);
});

it('publishes only the confirmed sharing reply while the subsequent read is still pending', async () => {
  let reads = 0;
  let releaseRead: ((answer: Response) => void) | undefined;
  const confirmed = { ...remote, tailnetHostname: 'owner.tail123.ts.net' };
  const { connection, registry } = fixture((_path, init) => {
    if (init?.method === 'PATCH')
      return Promise.resolve(Response.json(confirmed));
    reads += 1;
    if (reads === 1) return Promise.resolve(Response.json(remote));
    return new Promise((resolve) => {
      releaseRead = resolve;
    });
  });
  const atom = readRemoteAccess(connection);
  registry.mount(atom);
  await Effect.runPromise(AtomRegistry.getResult(registry, atom));
  const command = setRemoteAccess(connection);
  registry.mount(command);
  registry.set(command, {
    expected: remote.editing.fingerprint,
    change: { tailnetHostname: 'OWNER.TAIL123.TS.NET' },
  });
  await Effect.runPromise(
    AtomRegistry.getResult(registry, command, { suspendOnWaiting: true }),
  );
  expect(Option.getOrUndefined(AsyncResult.value(registry.get(atom)))).toEqual(
    confirmed,
  );
  expect(reads).toBe(2);
  releaseRead?.(Response.json(confirmed));
  await Effect.runPromise(
    AtomRegistry.getResult(registry, atom, { suspendOnWaiting: true }),
  );
});

it('a rejected update request leaves the confirmed offer intact and rechecks it', async () => {
  const requests: string[] = [];
  const { connection, registry } = fixture((_path, init) => {
    requests.push(init?.method ?? 'GET');
    return Promise.resolve(
      init?.method === 'POST'
        ? new Response(null, { status: 409 })
        : Response.json(offered),
    );
  });
  const atom = readServiceUpdate(connection);
  registry.mount(atom);
  await Effect.runPromise(AtomRegistry.getResult(registry, atom));
  const command = startServiceUpdate(connection);
  registry.mount(command);
  registry.set(command, '1.1.0');
  await expect(
    Effect.runPromise(
      AtomRegistry.getResult(registry, command, { suspendOnWaiting: true }),
    ),
  ).rejects.toMatchObject({ status: 409 });
  await Effect.runPromise(
    AtomRegistry.getResult(registry, atom, { suspendOnWaiting: true }),
  );
  expect(
    Option.getOrUndefined(AsyncResult.value(registry.get(atom))),
  ).toMatchObject({ running: false, available: true, version: '1.0.0' });
  expect(requests).toEqual(['GET', 'POST', 'GET']);
});

it.effect(
  'an accepted update survives a failed first restart read and reaches the confirmed new version',
  () =>
    Effect.gen(function* () {
      let reads = 0;
      const { connection, registry } = fixture((_path, init) => {
        if (init?.method === 'POST')
          return Promise.resolve(Response.json(running, { status: 202 }));
        reads += 1;
        return Promise.resolve(
          reads === 2
            ? new Response(null, { status: 503 })
            : Response.json(
                reads === 1
                  ? offered
                  : reads === 3
                    ? { ...updated, version: '1.0.0' }
                    : updated,
              ),
        );
      });
      connection.atoms.addGlobalLayer(
        Layer.succeed(Clock.Clock, yield* Clock.Clock),
      );
      const state = readServiceUpdate(connection);
      registry.mount(state);
      yield* AtomRegistry.getResult(registry, state);
      const command = startServiceUpdate(connection);
      registry.mount(command);
      const failure = yield* Effect.forkChild(
        AtomRegistry.toStream(registry, state).pipe(
          Stream.filter(AsyncResult.isFailure),
          Stream.take(1),
          Stream.runHead,
        ),
      );
      registry.set(command, '1.1.0');
      yield* AtomRegistry.getResult(registry, command, {
        suspendOnWaiting: true,
      });
      const disconnected = Option.getOrThrow(yield* Fiber.join(failure));
      expect(AsyncResult.isFailure(disconnected)).toBe(true);
      expect(
        Option.getOrUndefined(AsyncResult.value(disconnected)),
      ).toMatchObject({
        running: true,
        last: { target: '1.1.0', stage: 'downloading' },
      });
      yield* TestClock.adjust(1000);
      expect(yield* AtomRegistry.getResult(registry, state)).toMatchObject({
        running: false,
        version: '1.0.0',
        last: { stage: 'updated' },
      });
      yield* TestClock.adjust(1000);
      const confirmed = yield* AtomRegistry.getResult(registry, state);
      expect(confirmed.version).toBe('1.1.0');
      expect(confirmed.last?.stage).toBe('updated');
      expect(confirmed.running).toBe(false);
      yield* TestClock.adjust(3000);
      expect(reads).toBe(4);
    }),
);

it.each([
  {
    history: 'after reinstall at a newer version',
    initial: { ...updated, version: '1.2.0' },
    settled: { ...updated, version: '1.2.0' },
    expectedReads: 1,
  },
  {
    history: 'after reinstall at the old update source version',
    initial: { ...updated, version: '1.0.0' },
    settled: { ...updated, version: '1.0.0' },
    expectedReads: 1,
  },
  {
    history: 'on an unmanaged server',
    initial: { ...updated, managed: false, version: '1.0.0' },
    settled: { ...updated, managed: false, version: '1.0.0' },
    expectedReads: 1,
  },
  {
    history: 'when a running update becomes unmanaged',
    initial: running,
    settled: { ...updated, managed: false, version: '1.0.0' },
    expectedReads: 2,
  },
])(
  'stops polling completed history $history',
  async ({ initial, settled, expectedReads }) => {
    const proof = await Effect.runPromise(
      Effect.gen(function* () {
        let requests = 0;
        const client = fixture(async () =>
          Response.json(++requests === 1 ? initial : settled),
        );
        client.connection.atoms.addGlobalLayer(
          Layer.succeed(Clock.Clock, yield* Clock.Clock),
        );
        const observation = readServiceUpdate(client.connection);
        const dispose = client.registry.mount(observation);
        const first = yield* AtomRegistry.getResult(
          client.registry,
          observation,
        );
        yield* TestClock.adjust(5000);
        const final = Option.getOrUndefined(
          AsyncResult.value(client.registry.get(observation)),
        );
        dispose();
        return { first, final, requests };
      }).pipe(Effect.provide(TestClock.layer())),
    );
    expect(proof.first.version).toBe(initial.version);
    expect(proof.first.running).toBe(initial.running);
    expect(proof.final).toMatchObject({
      managed: settled.managed,
      version: settled.version,
      last: { stage: 'updated', target: '1.1.0' },
    });
    expect(proof.requests).toBe(expectedReads);
  },
);

it.each([
  { history: 'successful', failedBeforeRefresh: false },
  { history: 'failed', failedBeforeRefresh: true },
])(
  'marks a $history service check as waiting until its refresh settles',
  async ({ failedBeforeRefresh }) => {
    let reads = 0;
    const pendingRead = failedBeforeRefresh ? 3 : 2;
    const refresh = Promise.withResolvers<void>();
    const arrived = Promise.withResolvers<void>();
    const { connection, registry } = fixture(async () => {
      reads += 1;
      if (failedBeforeRefresh && reads === 2)
        return new Response(null, { status: 503 });
      if (reads === pendingRead) {
        arrived.resolve();
        await refresh.promise;
      }
      return Response.json(offered);
    });
    const atom = readServiceUpdate(connection);
    registry.mount(atom);
    await Effect.runPromise(AtomRegistry.getResult(registry, atom));
    if (failedBeforeRefresh) {
      registry.refresh(atom);
      await expect
        .poll(() => AsyncResult.isFailure(registry.get(atom)))
        .toBe(true);
    }
    registry.refresh(atom);
    try {
      await arrived.promise;
      expect(registry.get(atom).waiting).toBe(true);
      expect(serviceUpdateSnapshot(registry.get(atom))).toEqual(
        failedBeforeRefresh ? undefined : { ...offered, last: undefined },
      );
    } finally {
      refresh.resolve();
    }
    await expect.poll(() => registry.get(atom).waiting).toBe(false);
    expect(AsyncResult.isSuccess(registry.get(atom))).toBe(true);
    expect(reads).toBe(pendingRead);
  },
);

it.effect(
  'refreshes paired devices from other clients, clears denied access and recovers without a local command',
  () =>
    Effect.gen(function* () {
      let reads = 0;
      const device = {
        id: 'mac',
        label: 'MacBook',
        platform: 'macOS',
        createdAt: '2026-11-01T00:00:00Z',
        lastSeenAt: '2026-11-01T00:00:00Z',
        route: 'lan',
        trusted: true,
        canEditWaysIn: false,
        canManageSharing: true,
      };
      const phone = {
        ...device,
        id: 'phone',
        label: 'Phone',
        platform: 'iOS',
        trusted: false,
        canManageSharing: false,
      };
      const replies = [
        Response.json({ devices: [device], grants: [] }),
        Response.json({ devices: [device, phone], grants: [] }),
        new Response(null, { status: 503 }),
        new Response(null, { status: 401 }),
        new Response(null, { status: 403 }),
        Response.json({ devices: [phone], grants: [] }),
      ];
      const { connection, registry } = fixture(() =>
        Promise.resolve(
          replies[reads++] ?? Response.json({ devices: [phone], grants: [] }),
        ),
      );
      connection.atoms.addGlobalLayer(
        Layer.succeed(Clock.Clock, yield* Clock.Clock),
      );
      const atom = readPairedAccess(connection);
      const labels = () =>
        Option.getOrUndefined(
          AsyncResult.value(registry.get(atom)),
        )?.devices.map((device) => device.label);
      registry.mount(atom);
      yield* AtomRegistry.getResult(registry, atom);
      expect(labels()).toEqual(['MacBook']);
      yield* TestClock.adjust(1000);
      expect(labels()).toEqual(['MacBook', 'Phone']);
      yield* TestClock.adjust(1000);
      expect(AsyncResult.isFailure(registry.get(atom))).toBe(true);
      expect(labels()).toEqual(['MacBook', 'Phone']);
      yield* TestClock.adjust(1000);
      expect(AsyncResult.isFailure(registry.get(atom))).toBe(true);
      expect(Option.isNone(AsyncResult.value(registry.get(atom)))).toBe(true);
      yield* TestClock.adjust(1000);
      expect(
        Option.getOrUndefined(AsyncResult.value(registry.get(atom))),
      ).toBeNull();
      yield* TestClock.adjust(1000);
      expect(
        Option.getOrUndefined(AsyncResult.value(registry.get(atom)))?.devices,
      ).toEqual([phone]);
      expect(reads).toBe(6);
    }),
);

it.effect(
  'shares one access refresh between subscribers, never overlaps a slow read and stops when the last subscriber leaves',
  () =>
    Effect.gen(function* () {
      let reads = 0;
      let signal: AbortSignal | null | undefined;
      const { connection, registry } = fixture((_path, init) => {
        reads++;
        if (reads === 1)
          return Promise.resolve(Response.json({ devices: [], grants: [] }));
        signal = init?.signal;
        return pendingUntilAborted(init?.signal);
      });
      connection.atoms.addGlobalLayer(
        Layer.succeed(Clock.Clock, yield* Clock.Clock),
      );
      const atom = readPairedAccess(connection);
      const first = registry.mount(atom);
      const second = registry.mount(atom);
      yield* AtomRegistry.getResult(registry, atom);
      expect(reads).toBe(1);
      yield* TestClock.adjust(4000);
      expect(reads).toBe(2);
      expect(signal?.aborted).toBe(false);
      first();
      yield* TestClock.adjust(0);
      expect(signal?.aborted).toBe(false);
      second();
      yield* TestClock.adjust(0);
      expect(signal?.aborted).toBe(true);
      yield* TestClock.adjust(3000);
      expect(reads).toBe(2);
    }),
);
