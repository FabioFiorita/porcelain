import { expect, it } from 'vite-plus/test';
import { Clock, Effect, ManagedRuntime, Redacted } from 'effect';
import { TestClock } from 'effect/testing';
import { ConnectionError } from '../../../shared/api/connection-error.ts';
import { RequestError } from '../../../shared/api/request-error.ts';
import { ENVIRONMENT_PROTOCOL } from '@porcelain/contracts/shared';
import { createRouteTransport } from './route-transport.ts';
import type { AccessPlatformValue } from '../ports/access-platform.ts';

const remote = {
  environmentId: 'computer',
  name: 'Development server',
  address: 'http://192.168.1.2:4738',
  credential: Redacted.make('lan-secret'),
  deviceId: '11111111-1111-4111-8111-111111111111',
  alternateRoutes: [
    {
      address: 'https://development.example.ts.net',
      credential: Redacted.make('tailnet-secret'),
      deviceId: '22222222-2222-4222-8222-222222222222',
    },
  ],
};
const descriptor = {
  environmentId: 'computer',
  name: 'Development server',
  version: '1.0.0',
  protocol: ENVIRONMENT_PROTOCOL,
};
function fixture() {
  let lan: 'online' | 'offline' | 'other' | 'revoked' = 'online';
  const calls: {
    host: string;
    path: string;
    authorization: string | null;
    method: string;
  }[] = [];
  let failWrite = false;
  const send: AccessPlatformValue['send'] = async (url, init) => {
    calls.push({
      host: url.hostname,
      path: url.pathname,
      authorization: new Headers(init?.headers).get('authorization'),
      method: init?.method ?? 'GET',
    });
    if (url.hostname === '192.168.1.2' && lan === 'offline')
      throw new TypeError('LAN unavailable');
    if (url.pathname === '/api/health')
      return Response.json({
        status: 'ok',
        environmentId:
          lan === 'other' && url.hostname === '192.168.1.2'
            ? 'another-computer'
            : 'computer',
      });
    if (url.pathname === '/api/environment')
      return Response.json({
        ...descriptor,
        ...(lan === 'other' && url.hostname === '192.168.1.2'
          ? { environmentId: 'another-computer' }
          : {}),
      });
    if (url.pathname === '/api/session')
      return lan === 'revoked' && url.hostname === '192.168.1.2'
        ? new Response(null, { status: 401 })
        : Response.json({
            kind: 'device',
            trusted: false,
            deviceId:
              url.hostname === '192.168.1.2'
                ? '11111111-1111-4111-8111-111111111111'
                : '22222222-2222-4222-8222-222222222222',
          });
    if (failWrite && init?.method === 'POST') {
      lan = 'offline';
      throw new TypeError('Acknowledgement lost');
    }
    return Response.json({ host: url.hostname });
  };
  const routing = createRouteTransport(remote, send);
  return {
    routing,
    send,
    calls,
    setLan(value: typeof lan) {
      lan = value;
    },
    failWrites() {
      failWrite = true;
    },
  };
}

it('falls back to Tailscale with its own credential and returns to the preferred route after it answers two checks in a row', async () => {
  const subject = fixture();
  subject.setLan('offline');
  expect(
    await (await subject.routing.transport('/api/inventory')).json(),
  ).toEqual({ host: 'development.example.ts.net' });
  expect(subject.routing.active.value?.address).toBe(
    'https://development.example.ts.net',
  );
  expect(
    subject.calls
      .filter((call) => call.path === '/api/health')
      .every((call) => call.authorization === null),
  ).toBe(true);
  expect(
    subject.calls
      .filter((call) => call.path !== '/api/health')
      .map((call) => call.authorization),
  ).toEqual([
    'Bearer tailnet-secret',
    'Bearer tailnet-secret',
    'Bearer tailnet-secret',
  ]);
  subject.setLan('online');
  await subject.routing.transport('/api/inventory');
  expect(subject.calls.at(-1)?.host).toBe('development.example.ts.net');
  const [tailscale] = remote.alternateRoutes;
  const { checked, preferred } = subject.routing.checks;
  checked(remote);
  checked(tailscale);
  checked(remote);
  expect(preferred()).toBe(false);
  checked(remote);
  expect(preferred()).toBe(true);
  await subject.routing.transport('/api/inventory');
  expect(subject.calls.at(-1)?.host).toBe('192.168.1.2');
});

it('tries another route when a read fails but the preferred health and session still answer', async () => {
  const subject = fixture();
  const reads: string[] = [];
  const routing = createRouteTransport(remote, (url, init) => {
    if (url.pathname === '/api/inventory') {
      reads.push(url.hostname);
      if (url.hostname === '192.168.1.2')
        return Promise.reject(new TypeError('Read connection reset'));
    }
    return subject.send(url, init);
  });
  expect(await (await routing.transport('/api/inventory')).json()).toEqual({
    host: 'development.example.ts.net',
  });
  expect(reads).toEqual(['192.168.1.2', 'development.example.ts.net']);
});

it('preserves a healthy Tailscale route when its caller cancels a read', async () => {
  const subject = fixture();
  subject.setLan('offline');
  const started = Promise.withResolvers<void>();
  let hold = true;
  const routing = createRouteTransport(remote, (url, init) => {
    if (hold && url.pathname === '/api/inventory') {
      started.resolve();
      return new Promise((_resolve, reject) =>
        init?.signal?.addEventListener(
          'abort',
          () => reject(init?.signal?.reason),
          { once: true },
        ),
      );
    }
    return subject.send(url, init);
  });
  await Effect.runPromise(routing.select());
  subject.setLan('online');
  const controller = new AbortController();
  const pending = routing.transport('/api/inventory', {
    signal: controller.signal,
  });
  await started.promise;
  controller.abort();
  await expect(pending).rejects.toBeDefined();
  expect(routing.active.value?.address).toBe(
    'https://development.example.ts.net',
  );
  hold = false;
  await routing.transport('/api/inventory');
  expect(routing.active.value?.address).toBe(
    'https://development.example.ts.net',
  );
});

it('keeps a mixed revoked and unreachable set retryable until the offline route recovers', async () => {
  const subject = fixture();
  subject.setLan('revoked');
  let available = false;
  const routing = createRouteTransport(remote, (url, init) =>
    !available && url.hostname === 'development.example.ts.net'
      ? Promise.reject(new TypeError('VPN unavailable'))
      : subject.send(url, init),
  );
  await expect(Effect.runPromise(routing.select())).rejects.toBeInstanceOf(
    ConnectionError,
  );
  available = true;
  expect((await routing.transport('/api/inventory')).status).toBe(200);
  expect(routing.active.value?.address).toBe(
    'https://development.example.ts.net',
  );
});

it('reconsiders a failed route after the remaining routes were also unavailable', async () => {
  const subject = fixture();
  let readsAvailable = false;
  const routing = createRouteTransport(remote, (url, init) => {
    if (
      url.hostname === 'development.example.ts.net' ||
      (!readsAvailable && url.pathname === '/api/inventory')
    )
      return Promise.reject(new TypeError('Route unavailable'));
    return subject.send(url, init);
  });
  await expect(routing.transport('/api/inventory')).rejects.toBeDefined();
  readsAvailable = true;
  expect((await routing.transport('/api/inventory')).status).toBe(200);
  expect(routing.active.value?.address).toBe(remote.address);
});

it.each(['other', 'revoked'] as const)(
  'uses the authorized fallback when the LAN host is %s',
  async (state) => {
    const subject = fixture();
    subject.setLan(state);
    await subject.routing.transport('/api/inventory');
    expect(subject.routing.active.value?.address).toBe(
      'https://development.example.ts.net',
    );
    if (state === 'other')
      expect(
        subject.calls.filter((call) => call.host === '192.168.1.2'),
      ).toEqual([
        {
          host: '192.168.1.2',
          path: '/api/health',
          authorization: null,
          method: 'GET',
        },
      ]);
  },
);

it('never replays a write whose acknowledgement was lost', async () => {
  const subject = fixture();
  await subject.routing.transport('/api/inventory');
  subject.failWrites();
  await expect(
    subject.routing.transport('/api/comments', {
      method: 'POST',
      body: 'comment',
    }),
  ).rejects.toThrow('Acknowledgement lost');
  expect(subject.calls.filter((call) => call.method === 'POST')).toEqual([
    {
      host: '192.168.1.2',
      path: '/api/comments',
      authorization: 'Bearer lan-secret',
      method: 'POST',
    },
  ]);
  await subject.routing.transport('/api/inventory');
  expect(subject.routing.active.value?.address).toBe(
    'https://development.example.ts.net',
  );
});

function hangingRoute() {
  const requested = Promise.withResolvers<AbortSignal | undefined>();
  const aborted = Promise.withResolvers<void>();
  const send: AccessPlatformValue['send'] = (_url, init) => {
    requested.resolve(init?.signal ?? undefined);
    return new Promise((_resolve, reject) =>
      init?.signal?.addEventListener(
        'abort',
        () => {
          aborted.resolve();
          reject(init.signal?.reason);
        },
        { once: true },
      ),
    );
  };
  return { send, requested: requested.promise, aborted: aborted.promise };
}

async function routingWithSilentPreferred(send: AccessPlatformValue['send']) {
  const runtime = ManagedRuntime.make(TestClock.layer());
  const clock = await runtime.runPromise(Clock.Clock);
  const preferred = hangingRoute();
  const routing = createRouteTransport(
    remote,
    (url, init) =>
      url.origin === remote.address
        ? preferred.send(url, init)
        : send(url, init),
    clock,
  );
  return { runtime, preferred, routing };
}

it('cancels an unreachable preferred route before trying another route', async () => {
  const preferred = hangingRoute();
  const controller = new AbortController();
  const calls: string[] = [];
  const routing = createRouteTransport(remote, (url, init) => {
    calls.push(url.origin);
    return preferred.send(url, init);
  });
  const pending = routing.transport('/api/inventory', {
    signal: controller.signal,
  });
  await preferred.requested;
  controller.abort();
  await expect(pending).rejects.toBeDefined();
  await preferred.aborted;
  expect(calls).toEqual(['http://192.168.1.2:4738']);
  expect(routing.active.value).toBeUndefined();
});

it('uses a healthy alternate after a 500 ms head start and cancels the pending LAN probe', async ({
  onTestFinished,
}) => {
  const subject = fixture();
  const { runtime, preferred, routing } = await routingWithSilentPreferred(
    subject.send,
  );
  onTestFinished(() => runtime.dispose());
  const result = routing.transport('/api/inventory');
  const signal = await preferred.requested;
  await runtime.runPromise(TestClock.adjust(499));
  expect(signal?.aborted).toBe(false);
  expect(subject.calls).toEqual([]);
  await runtime.runPromise(TestClock.adjust(1));
  expect(subject.calls[0]?.path).toBe('/api/health');
  await result;
  await preferred.aborted;
  expect(routing.active.value?.address).toBe(
    'https://development.example.ts.net',
  );
});

it('keeps a pending preferred route eligible until its own timeout when the alternate refuses access', async ({
  onTestFinished,
}) => {
  const subject = fixture();
  const { runtime, preferred, routing } = await routingWithSilentPreferred(
    (url, init) =>
      url.pathname === '/api/session'
        ? Promise.resolve(new Response(null, { status: 401 }))
        : subject.send(url, init),
  );
  onTestFinished(() => runtime.dispose());
  const failure = expect(
    routing.transport('/api/inventory'),
  ).rejects.toBeInstanceOf(ConnectionError);
  const signal = await preferred.requested;
  await runtime.runPromise(TestClock.adjust(2499));
  expect(signal?.aborted).toBe(false);
  await runtime.runPromise(TestClock.adjust(1));
  await failure;
  await preferred.aborted;
});

it('reads inventory from the delayed preferred route after the alternate refuses access', async ({
  onTestFinished,
}) => {
  const subject = fixture();
  const runtime = ManagedRuntime.make(TestClock.layer());
  onTestFinished(() => runtime.dispose());
  const clock = await runtime.runPromise(Clock.Clock);
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const nextProbe = Promise.withResolvers<void>();
  const routing = createRouteTransport(
    {
      ...remote,
      alternateRoutes: [
        ...remote.alternateRoutes,
        {
          address: 'https://last.example.test',
          credential: remote.credential,
          deviceId: remote.deviceId,
        },
      ],
    },
    async (url, init) => {
      if (url.origin === remote.address && url.pathname === '/api/health') {
        started.resolve();
        await release.promise;
      }
      if (url.hostname === 'last.example.test') {
        nextProbe.resolve();
        return new Response(null, { status: 503 });
      }
      if (url.origin !== remote.address && url.pathname === '/api/session') {
        return new Response(null, { status: 401 });
      }
      return subject.send(url, init);
    },
    clock,
  );
  const inventory = routing.transport('/api/inventory');
  await started.promise;
  await runtime.runPromise(TestClock.adjust(500));
  await Promise.race([nextProbe.promise, inventory]);
  release.resolve();
  expect(await (await inventory).json()).toEqual({ host: '192.168.1.2' });
});

it('retries a failed read once over the authorized fallback', async () => {
  const subject = fixture();
  await subject.routing.transport('/api/inventory');
  subject.setLan('offline');
  await expect(
    subject.routing
      .transport('/api/inventory')
      .then((response) => response.json()),
  ).resolves.toEqual({ host: 'development.example.ts.net' });
  expect(
    subject.calls
      .filter((call) => call.path === '/api/inventory')
      .map((call) => call.host),
  ).toEqual(['192.168.1.2', '192.168.1.2', 'development.example.ts.net']);
});

it('keeps a typed authorization failure when all route credentials are revoked', async () => {
  const routing = createRouteTransport(remote, (url) =>
    Promise.resolve(
      url.pathname === '/api/health'
        ? Response.json({ status: 'ok', environmentId: 'computer' })
        : url.pathname === '/api/environment'
          ? Response.json(descriptor)
          : new Response(null, { status: 401 }),
    ),
  );
  const result = await Effect.runPromise(routing.select().pipe(Effect.result));
  expect(result._tag).toBe('Failure');
  if (result._tag === 'Failure')
    expect(result.failure).toBeInstanceOf(RequestError);
});
