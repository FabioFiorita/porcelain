import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { Cause, Effect, Exit, Fiber } from 'effect';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vite-plus/test';
import { LIMITS } from '../config/limits.ts';
import { ownerSocketPath } from '../config/owner-socket-settings.ts';
import { ownerClient, ownerRequest, probeOwner } from './owner-client.ts';
import { shareRemoteAccess } from './share-command.ts';

const owned: { directory: string; server: Server }[] = [];
afterEach(async () => {
  for (const { directory, server } of owned.splice(0)) {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    await rm(directory, { recursive: true, force: true });
  }
});
async function fixture(
  answer: (
    path: string,
    body: unknown,
  ) => { status: number; body: unknown } | undefined,
) {
  const directory = await mkdtemp(join(temporaryRoot, 'pc-owner-'));
  const calls: {
    method: string | undefined;
    path: string | undefined;
    body: unknown;
  }[] = [];
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      const body: unknown = text ? JSON.parse(text) : undefined;
      calls.push({ method: request.method, path: request.url, body });
      const result = answer(request.url ?? '', body);
      if (result === undefined) return;
      response.writeHead(result.status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(result.body));
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(ownerSocketPath(directory), resolve);
  });
  owned.push({ directory, server });
  return {
    api: await Effect.runPromise(ownerClient(directory, 1000)),
    calls,
    directory,
    server,
  };
}

const sharingOff = { enabled: false, status: { kind: 'off' } };
const lanOn = {
  enabled: true,
  status: { kind: 'on', urls: ['http://192.168.1.20:4173'] },
};
const lanStarting = { enabled: true, status: { kind: 'starting' } };
const lanPaused = { enabled: true, status: { kind: 'paused' } };
const lanNotStarted = { enabled: true, status: { kind: 'off' } };
const startupLanUrl = 'http://0.0.0.0:4173';

it.each([
  {
    name: 'LAN already on',
    lan: lanOn,
    expectedStatus: 'on  http://192.168.1.20:4173',
    warns: true,
  },
  {
    name: 'LAN turned on by the command',
    lan: sharingOff,
    setLan: { on: true, after: lanOn },
    expectedStatus: 'on  http://192.168.1.20:4173',
    warns: true,
  },
  {
    name: 'LAN still checking after enabling',
    lan: sharingOff,
    setLan: { on: true, after: lanStarting },
    expectedStatus: 'checking',
    warns: true,
  },
  {
    name: 'LAN paused until this computer rejoins the network',
    lan: lanPaused,
    expectedStatus:
      'paused: this computer is on another network than the one it was turned on for',
    warns: true,
  },
  {
    name: 'LAN enabled and not started',
    lan: lanNotStarted,
    expectedStatus: 'on, not started yet',
    warns: true,
  },
  {
    name: 'managed LAN still listening after disabling',
    lan: lanOn,
    setLan: { on: false, after: { ...lanOn, enabled: false } },
    expectedStatus: 'on  http://192.168.1.20:4173',
    warns: true,
  },
  {
    name: 'startup LAN listener alone',
    lan: sharingOff,
    startupLan: startupLanUrl,
    expectedStatus: 'off',
    warns: true,
  },
  {
    name: 'startup LAN listener after disabling managed LAN',
    lan: lanOn,
    startupLan: startupLanUrl,
    setLan: { on: false, after: sharingOff },
    expectedStatus: 'off',
    warns: true,
  },
  {
    name: 'HTTPS-only sharing',
    lan: sharingOff,
    tailnet: {
      enabled: true,
      status: { kind: 'on', urls: ['https://laptop.example.ts.net'] },
    },
    expectedStatus: 'off',
    warns: false,
  },
  {
    name: 'sharing off',
    lan: sharingOff,
    expectedStatus: 'off',
    warns: false,
  },
])(
  'reports the LAN status and disclosure with $name',
  async ({
    lan,
    setLan,
    tailnet = sharingOff,
    startupLan,
    expectedStatus,
    warns,
  }) => {
    let managedLan = lan;
    const test = await fixture((path, body) => {
      if (path !== '/remote-access') return undefined;
      if (body !== undefined && setLan !== undefined) managedLan = setLan.after;
      return {
        status: 200,
        body: {
          routes: { lan: managedLan, tailnet, cloudflare: sharingOff },
          serviceUrl: startupLan ?? 'http://127.0.0.1:4173',
          editing: { fingerprint: 'a'.repeat(64) },
        },
      };
    });
    const stdout: string[] = [];
    const stderr: string[] = [];
    const code = await Effect.runPromise(
      shareRemoteAccess(
        test.directory,
        setLan === undefined
          ? { kind: 'show' }
          : { kind: 'lan', on: setLan.on },
        {
          stdout: (message) => stdout.push(message),
          stderr: (message) => stderr.push(message),
        },
        {
          ...LIMITS,
          cli: { ...LIMITS.cli, shareSettleMs: 10, sharePollMs: 10 },
        },
      ),
    );

    expect(code).toBe(0);
    expect(stderr).toEqual([]);
    if (setLan !== undefined)
      expect(test.calls).toContainEqual({
        method: 'PATCH',
        path: '/remote-access',
        body: { expected: 'a'.repeat(64), change: { lan: setLan.on } },
      });
    const report = stdout.join('');
    if (warns) {
      expect(report).toContain('Warning: LAN sharing uses unencrypted HTTP.');
      expect(report).toContain(
        'Anyone on the same network can read what Porcelain shows and the device credentials it sends. For an encrypted connection, use Tailscale.',
      );
      expect(report).toContain('porcelain share tailscale <hostname>');
    } else expect(report).not.toContain('Warning: LAN sharing');
    expect(report).toContain(`  Managed LAN    ${expectedStatus}\n`);
    if (startupLan !== undefined) {
      expect(report).toContain(`Startup listener  on  ${startupLan}`);
      expect(report).toContain('porcelain serve --host 127.0.0.1');
    } else expect(report).not.toContain('Startup listener  on');
  },
);

it('uses the native owner paths and validates JSON in both directions over the actual socket', async () => {
  const test = await fixture((path) => ({
    status: 200,
    body:
      path === '/access'
        ? { grants: [], devices: [] }
        : { id: 'device-1', trusted: true },
  }));
  await expect(
    Effect.runPromise(ownerRequest(test.api.administration.listAccess())),
  ).resolves.toEqual({ grants: [], devices: [] });
  await expect(
    Effect.runPromise(
      ownerRequest(
        test.api.administration.setDeviceTrust({
          payload: { id: 'device-1', trusted: true },
        }),
      ),
    ),
  ).resolves.toEqual({ id: 'device-1', trusted: true });
  expect(test.calls).toEqual([
    { method: 'GET', path: '/access', body: undefined },
    {
      method: 'POST',
      path: '/access/trust',
      body: { id: 'device-1', trusted: true },
    },
  ]);
});

it('reports an absent owner socket and a malformed successful answer', async () => {
  const test = await fixture(() => ({ status: 200, body: { invalid: true } }));
  await expect(
    Effect.runPromise(ownerRequest(test.api.administration.listAccess())),
  ).rejects.toMatchObject({
    name: 'OwnerRequestError',
    message: 'The server answered unrecognizably.',
  });
  const absent = join(test.directory, 'missing');
  await expect(
    Effect.runPromise(
      ownerRequest(
        (
          await Effect.runPromise(ownerClient(absent, 1000))
        ).administration.listAccess(),
      ),
    ),
  ).rejects.toMatchObject({
    name: 'OwnerRequestError',
    message: `Porcelain is not running for ${absent}.`,
  });
});

it('keeps refused owner response messages in the typed error channel', async () => {
  const test = await fixture(() => ({
    status: 503,
    body: { message: 'Owner is shutting down.' },
  }));
  const exit = await Effect.runPromiseExit(
    ownerRequest(test.api.administration.listAccess()),
  );
  expect(Exit.isFailure(exit)).toBe(true);
  if (Exit.isFailure(exit)) {
    expect(Cause.hasDies(exit.cause)).toBe(false);
    expect(Cause.squash(exit.cause)).toMatchObject({
      _tag: 'OwnerRequestError',
      message: 'Owner is shutting down.',
    });
  }
});

it('times out a silent owner and releases its connection', async () => {
  const test = await fixture(() => undefined);
  const closed = Promise.withResolvers<void>();
  test.server.once('connection', (socket) =>
    socket.once('close', () => closed.resolve()),
  );
  const api = await Effect.runPromise(ownerClient(test.directory, 50));
  const exit = await Effect.runPromiseExit(
    ownerRequest(api.administration.listAccess()),
  );
  expect(Exit.isFailure(exit)).toBe(true);
  if (Exit.isFailure(exit)) {
    expect(Cause.hasDies(exit.cause)).toBe(false);
    expect(Cause.squash(exit.cause)).toMatchObject({
      _tag: 'OwnerRequestError',
      message: 'The server did not answer in time.',
    });
  }
  await closed.promise;
});

it('interrupts an in-flight owner request and closes the actual socket', async () => {
  const test = await fixture(() => undefined);
  const arrived = Promise.withResolvers<void>();
  const closed = Promise.withResolvers<void>();
  test.server.once('request', (request) => {
    request.socket.once('close', () => closed.resolve());
    arrived.resolve();
  });
  const exit = await Effect.runPromise(
    Effect.gen(function* () {
      const request = yield* Effect.forkChild(
        ownerRequest(test.api.administration.listAccess()),
      );
      yield* Effect.promise(() => arrived.promise);
      yield* Fiber.interrupt(request);
      return yield* Fiber.await(request);
    }),
  );
  expect(Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)).toBe(
    true,
  );
  await closed.promise;
});

it('keeps absent, failed and malformed status probes distinct', async () => {
  const test = await fixture((path) => ({
    status: path === '/status' ? 503 : 200,
    body: {},
  }));
  await expect(
    Effect.runPromise(
      probeOwner({
        socketPath: ownerSocketPath(test.directory),
        timeoutMs: 1000,
      }),
    ),
  ).resolves.toEqual({
    kind: 'unreadable',
    reason: 'the owner socket answered 503',
  });
  await expect(
    Effect.runPromise(
      probeOwner({
        socketPath: ownerSocketPath(join(test.directory, 'missing')),
        timeoutMs: 1000,
      }),
    ),
  ).resolves.toEqual({ kind: 'absent' });
  const malformed = await fixture(() => ({ status: 200, body: {} }));
  await expect(
    Effect.runPromise(
      probeOwner({
        socketPath: ownerSocketPath(malformed.directory),
        timeoutMs: 1000,
      }),
    ),
  ).resolves.toEqual({
    kind: 'unreadable',
    reason: 'the owner socket answered something unrecognizable',
  });
});
