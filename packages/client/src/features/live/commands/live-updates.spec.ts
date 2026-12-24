import { ENVIRONMENT_PROTOCOL } from '@porcelain/contracts/shared';
import { expect, it } from '@effect/vitest';
import {
  Cause,
  Effect,
  Exit,
  Queue,
  Schema,
  Scope,
  Stream,
  Redacted,
} from 'effect';
import { createRouteTransport } from '../../access/store/route-transport.ts';
import { remoteLiveUpdates } from './remote-live-updates.ts';
import { RpcSerialization, RpcServer } from 'effect/rpc';
import { Socket, SocketServer } from 'effect/socket';
import { NetAddress } from 'effect/net';
import { TestClock } from 'effect/testing';
import { LiveUpdatesRpc, type LiveNotice } from '@porcelain/contracts/access';
import { RequestError } from '@porcelain/client/transport';
import type { LiveSubscription } from '../ports/live-update.ts';
import type { LiveDiagnostic } from '../rules/diagnostics.ts';
import { createLiveUpdates } from './live-updates.ts';

const decodeFrameTag = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      _tag: Schema.String,
      requestId: Schema.optional(Schema.Unknown),
    }),
  ),
);

const socketPort = (sendReady = true, revision: number | 'unreported' = 0) =>
  Effect.gen(function* () {
    let silent = false;
    let holdNextReply = false;
    let heldReply: string | undefined;
    let pongs = 0;
    let noticesRequest: unknown;
    const frames = yield* Queue.make<string, Socket.SocketError>();
    const requests = yield* Queue.make<string, Socket.SocketError>();
    const closed = yield* Queue.make<void>();
    const followed = yield* Queue.make<LiveSubscription>();
    const notices = yield* Queue.make<LiveNotice>();
    const socket = Socket.make({
      reader: Effect.acquireRelease(
        Effect.succeed({
          pull: Effect.map(Queue.take(frames), (frame) => [frame] as const),
          upgrade: () => Effect.void,
        }),
        () =>
          Effect.gen(function* () {
            yield* Queue.failCause(
              requests,
              Cause.fail(
                new Socket.SocketError({
                  reason: new Socket.SocketCloseError({ code: 1000 }),
                }),
              ),
            );
            yield* Queue.offer(closed, undefined);
          }),
      ),
      writer: Effect.succeed({
        write: (frame) =>
          typeof frame === 'string'
            ? Queue.offer(requests, frame).pipe(Effect.asVoid)
            : Effect.void,
        writeAll: (batch) =>
          Effect.forEach(
            batch,
            (frame) =>
              typeof frame === 'string'
                ? Queue.offer(requests, frame)
                : Effect.void,
            { discard: true },
          ),
      }),
    });
    const send = Effect.fn(function* (
      frame: Uint8Array | string | Socket.CloseEvent,
    ) {
      if (silent || typeof frame !== 'string') return;
      const { _tag, requestId } = decodeFrameTag(frame);
      if (_tag === 'Chunk') noticesRequest = requestId;
      if (_tag === 'Exit' && holdNextReply) {
        holdNextReply = false;
        heldReply = frame;
        return;
      }
      if (_tag === 'Pong') pongs++;
      yield* Queue.offer(frames, frame);
    });
    const serverSocket = Socket.make({
      reader: Effect.succeed({
        pull: Effect.map(Queue.take(requests), (frame) => [frame] as const),
        upgrade: () => Effect.void,
      }),
      writer: Effect.succeed({
        write: send,
        writeAll: (batch) => Effect.forEach(batch, send, { discard: true }),
      }),
    });
    const protocol = yield* RpcServer.makeProtocolSocketServer.pipe(
      Effect.provideService(SocketServer.SocketServer, {
        address: NetAddress.unixPathAddress('/live-rpc-test'),
        run: (handle) =>
          handle(serverSocket).pipe(Effect.orDie, Effect.andThen(Effect.never)),
      }),
      Effect.provideService(
        RpcSerialization.RpcSerialization,
        RpcSerialization.json,
      ),
    );
    const handlers = yield* LiveUpdatesRpc.toHandlers({
      notices: () =>
        Stream.concat(
          sendReady
            ? Stream.succeed<LiveNotice>({ type: 'ready' })
            : Stream.never,
          Stream.fromQueue(notices),
        ),
      follow: (value) =>
        Queue.offer(followed, value).pipe(
          Effect.andThen(
            Queue.offer(
              notices,
              revision === 'unreported'
                ? { type: 'subscribed' }
                : { type: 'subscribed', revision },
            ),
          ),
          Effect.asVoid,
        ),
    });
    yield* RpcServer.make(LiveUpdatesRpc, { disableTracing: true }).pipe(
      Effect.provideContext(handlers),
      Effect.provideService(RpcServer.Protocol, protocol),
      Effect.forkScoped,
    );
    yield* Effect.addFinalizer(() =>
      Queue.failCause(
        requests,
        Cause.fail(
          new Socket.SocketError({
            reason: new Socket.SocketCloseError({ code: 1000 }),
          }),
        ),
      ),
    );
    return {
      socket,
      followed,
      closed,
      holdFollowReply: () => {
        holdNextReply = true;
      },
      hasHeldReply: () => heldReply !== undefined,
      releaseFollowReply: () => {
        if (heldReply === undefined) return;
        Queue.offerUnsafe(frames, heldReply);
        heldReply = undefined;
      },
      pongs: () => pongs,
      sendUnknownNotice: () =>
        Queue.offerUnsafe(
          frames,
          JSON.stringify({
            _tag: 'Chunk',
            requestId: noticesRequest,
            values: [{ type: 'from-a-newer-server' }],
          }),
        ),
      silence: () => {
        silent = true;
      },
      disconnect: (code: number, closeReason?: string) =>
        Queue.failCauseUnsafe(
          frames,
          Cause.fail(
            new Socket.SocketError({
              reason: new Socket.SocketCloseError({ code, closeReason }),
            }),
          ),
        ),
    };
  });

it.effect(
  'reconnects after the bounded delay, resends the typed subscription and closes sockets on cancellation',
  () =>
    Effect.gen(function* () {
      const openings =
        yield* Queue.make<Effect.Success<ReturnType<typeof socketPort>>>();
      const readies = yield* Queue.make<boolean>();
      let reconnects = 0;
      let revoked = 0;
      const scope = yield* Scope.fork(yield* Scope.Scope, 'sequential');
      const serverScope = yield* Scope.Scope;
      const port = createLiveUpdates(
        Effect.gen(function* () {
          return yield* recordedSocket(serverScope, openings);
        }),
        yield* Effect.context(),
      );
      const live = yield* port
        .connect({
          onNotice: () => {},
          onReady: ({ catchUp }) => {
            Queue.offerUnsafe(readies, catchUp);
          },
          onReconnect: () => {
            reconnects += 1;
          },
          onUnauthorized: () => {
            revoked += 1;
          },
        })
        .pipe(Effect.provideService(Scope.Scope, scope));
      const subscription = {
        projects: ['11111111-1111-4111-8111-111111111111'],
        worktrees: [],
      } as const;
      live.subscribe(subscription);
      const first = yield* Queue.take(openings);
      expect(yield* Queue.take(readies)).toBe(false);
      expect(yield* Queue.take(first.followed)).toStrictEqual(subscription);
      first.disconnect(1006);
      yield* Queue.take(first.closed);
      yield* TestClock.adjust(499);
      expect(yield* Queue.size(openings)).toBe(0);
      yield* TestClock.adjust(1);
      const second = yield* Queue.take(openings);
      expect(yield* Queue.take(readies)).toBe(true);
      expect(yield* Queue.take(second.followed)).toStrictEqual(subscription);
      expect(reconnects).toBe(1);
      expect(revoked).toBe(0);
      yield* Scope.close(scope, Exit.void);
      yield* Queue.take(second.closed);
      yield* TestClock.adjust(20000);
      expect(yield* Queue.size(openings)).toBe(0);
    }),
);

it.effect(
  'a revoked RPC socket closes without scheduling another connection',
  () =>
    Effect.gen(function* () {
      const serverScope = yield* Scope.Scope;
      const revoked = yield* Queue.make<void>();
      const openings =
        yield* Queue.make<Effect.Success<ReturnType<typeof socketPort>>>();
      let attempts = 0;
      const scope = yield* Scope.fork(yield* Scope.Scope, 'sequential');
      yield* createLiveUpdates(
        Effect.gen(function* () {
          attempts += 1;
          return yield* recordedSocket(serverScope, openings);
        }),
        yield* Effect.context(),
      )
        .connect(revocationCallbacks(revoked))
        .pipe(Effect.provideService(Scope.Scope, scope));
      const opened = yield* Queue.take(openings);
      opened.disconnect(4001);
      yield* Queue.take(revoked);
      yield* Queue.take(opened.closed);
      yield* TestClock.adjust(20000);
      expect(attempts).toBe(1);
    }),
);

it.effect('a rejected live ticket stops before opening an RPC socket', () =>
  Effect.gen(function* () {
    const revoked = yield* Queue.make<void>();
    let attempts = 0;
    const scope = yield* Scope.fork(yield* Scope.Scope, 'sequential');
    yield* createLiveUpdates(
      Effect.suspend(() => {
        attempts += 1;
        return Effect.fail(
          new RequestError({ status: 401, message: 'Access revoked' }),
        );
      }),
      yield* Effect.context(),
    )
      .connect(revocationCallbacks(revoked))
      .pipe(Effect.provideService(Scope.Scope, scope));
    yield* Queue.take(revoked);
    yield* TestClock.adjust(20000);
    expect(attempts).toBe(1);
  }),
);

const recordedSocket = Effect.fn(function* (
  serverScope: Scope.Scope,
  openings: Queue.Queue<Effect.Success<ReturnType<typeof socketPort>>>,
  sendReady: boolean = true,
  revision: number | 'unreported' = 0,
) {
  const opened = yield* socketPort(sendReady, revision).pipe(
    Effect.provideService(Scope.Scope, serverScope),
  );
  yield* Queue.offer(openings, opened);
  return opened.socket;
});
function revocationCallbacks(revoked: Queue.Queue<void>) {
  return {
    onNotice: () => {},
    onReady: () => {},
    onReconnect: () => {},
    onUnauthorized: () => {
      Queue.offerUnsafe(revoked, undefined);
    },
  };
}

function activityFixture() {
  let active = true;
  let changed: ((event?: 'suspend' | 'resume') => void) | undefined;
  return {
    port: {
      isActive: () => active,
      subscribe: (listener: (event?: 'suspend' | 'resume') => void) => {
        changed = listener;
        return () => {
          changed = undefined;
        };
      },
    },
    setActive(value: boolean) {
      active = value;
      changed?.();
    },
    resume() {
      changed?.('resume');
    },
    suspend() {
      changed?.('suspend');
    },
    subscribed: () => changed !== undefined,
  };
}

function savedRouteResponse(path: string) {
  return Response.json(
    path === '/api/health'
      ? { status: 'ok', environmentId: 'computer' }
      : path === '/api/environment'
        ? {
            environmentId: 'computer',
            name: 'Computer',
            version: null,
            protocol: ENVIRONMENT_PROTOCOL,
          }
        : path === '/api/live/tickets'
          ? { ticket: 'ticket', expiresAt: '2026-10-18T00:00:00.000Z' }
          : { kind: 'owner' },
  );
}

function routedFixture() {
  const remote = {
    environmentId: 'computer',
    name: 'Computer',
    address: 'http://192.168.1.2:4738',
    credential: Redacted.make('lan'),
    alternateRoutes: [
      {
        address: 'https://development.example.ts.net',
        credential: Redacted.make('tailnet'),
      },
    ],
  };
  let revoked = false;
  let tailnetAvailable = true;
  let lanAvailable = true;
  let lanSilent = false;
  const routing = createRouteTransport(remote, async (url, init) => {
    if (lanSilent && url.hostname === '192.168.1.2')
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(init.signal?.reason),
        );
      });
    if (!tailnetAvailable && url.hostname === 'development.example.ts.net')
      throw new TypeError('VPN unavailable');
    if (!lanAvailable && url.hostname === '192.168.1.2')
      throw new TypeError('Network unreachable');
    if (
      revoked &&
      url.hostname === '192.168.1.2' &&
      url.pathname === '/api/session'
    )
      return new Response(null, { status: 401 });
    return savedRouteResponse(url.pathname);
  });
  return {
    remote,
    routing,
    revokeLan() {
      revoked = true;
    },
    tailnet(value: boolean) {
      tailnetAvailable = value;
    },
    lan(value: boolean) {
      lanAvailable = value;
    },
    silenceLan() {
      lanSilent = true;
    },
  };
}

const routedSession = Effect.fn(function* (
  lan: 'online' | 'revoked' | 'bad-upgrade' = 'online',
) {
  const { serverScope, scope, openings } = yield* reconnectionFixture;
  const subject = routedFixture();
  const failedUpgrades = yield* Queue.make<void>();
  const activity = activityFixture();
  const hosts: string[] = [];
  let unauthorized = 0;
  if (lan === 'revoked') {
    subject.revokeLan();
    subject.tailnet(false);
  }
  yield* remoteLiveUpdates(
    subject.remote.address,
    subject.routing.transport,
    (url) => {
      const host = new URL(url).hostname;
      hosts.push(host);
      return lan === 'bad-upgrade' && host === '192.168.1.2'
        ? Effect.succeed(
            Socket.make({
              reader: Queue.offer(failedUpgrades, undefined).pipe(
                Effect.andThen(
                  Effect.fail(
                    new Socket.SocketError({
                      reason: new Socket.SocketOpenError({
                        kind: 'Unknown',
                        cause: 'Upgrade unavailable',
                      }),
                    }),
                  ),
                ),
              ),
              writer: Effect.succeed({
                write: () => Effect.void,
                writeAll: () => Effect.void,
              }),
            }),
          )
        : recordedSocket(serverScope, openings);
    },
    subject.routing,
    activity.port,
  )
    .connect({
      onNotice() {},
      onReady() {},
      onReconnect() {},
      onUnauthorized() {
        unauthorized++;
      },
    })
    .pipe(Effect.provideService(Scope.Scope, scope));
  return {
    failedUpgrades,
    subject,
    activity,
    hosts,
    scope,
    openings,
    unauthorized: () => unauthorized,
  };
});

it.effect(
  'a socket upgrade failure tries the alternate before reopening the preferred route',
  () =>
    Effect.gen(function* () {
      const session = yield* routedSession('bad-upgrade');
      yield* Queue.take(session.failedUpgrades);
      yield* TestClock.adjust(500);
      expect(session.hosts).toEqual([
        '192.168.1.2',
        'development.example.ts.net',
      ]);
      const opened = yield* Queue.take(session.openings);
      yield* Queue.take(opened.followed);
      yield* Scope.close(session.scope, Exit.void);
    }),
);

it.effect(
  'a dropped LAN socket reconnects on the LAN while it still answers and foreground keeps it',
  () =>
    Effect.gen(function* () {
      const { scope, openings, hosts, activity } = yield* routedSession();
      const first = yield* Queue.take(openings);
      yield* Queue.take(first.followed);
      first.disconnect(1006);
      yield* Queue.take(first.closed);
      yield* TestClock.adjust(500);
      const second = yield* Queue.take(openings);
      yield* Queue.take(second.followed);
      expect(hosts).toEqual(['192.168.1.2', '192.168.1.2']);
      activity.setActive(false);
      activity.setActive(true);
      yield* TestClock.adjust(1);
      expect(yield* Queue.size(second.closed)).toBe(0);
      expect(yield* Queue.size(openings)).toBe(0);
      expect(hosts).toEqual(['192.168.1.2', '192.168.1.2']);
      yield* Scope.close(scope, Exit.void);
    }),
);

const hostsOnceReopened = Effect.fn(function* (
  session: Effect.Success<ReturnType<typeof routedSession>>,
) {
  yield* TestClock.adjust(500);
  yield* TestClock.adjust(1000);
  const reopened = yield* Queue.take(session.openings);
  yield* Queue.take(reopened.followed);
  yield* Scope.close(session.scope, Exit.void);
  return session.hosts;
});

it.effect(
  'a dropped LAN socket advances to Tailscale once the LAN stops answering',
  () =>
    Effect.gen(function* () {
      const session = yield* routedSession();
      const { openings, subject } = session;
      const first = yield* Queue.take(openings);
      yield* Queue.take(first.followed);
      subject.lan(false);
      first.disconnect(1006);
      yield* Queue.take(first.closed);
      expect(yield* hostsOnceReopened(session)).toEqual([
        '192.168.1.2',
        'development.example.ts.net',
      ]);
    }),
);

it.effect(
  'a phone that slept on the LAN and wakes elsewhere is on Tailscale within four seconds',
  () =>
    Effect.gen(function* () {
      const session = yield* routedSession();
      const { openings, subject, activity } = session;
      const first = yield* Queue.take(openings);
      yield* Queue.take(first.followed);
      activity.setActive(false);
      yield* TestClock.adjust(12_000);
      first.silence();
      subject.silenceLan();
      activity.setActive(true);
      yield* TestClock.adjust(2500);
      yield* Queue.take(first.closed);
      expect(yield* hostsOnceReopened(session)).toEqual([
        '192.168.1.2',
        'development.example.ts.net',
      ]);
    }),
);

const mixedRecovery = Effect.fn(function* (established: boolean) {
  const session = yield* routedSession(established ? 'online' : 'revoked');
  if (established) {
    const first = yield* Queue.take(session.openings);
    yield* Queue.take(first.followed);
    session.subject.revokeLan();
    session.subject.tailnet(false);
    first.disconnect(4001);
    yield* Queue.take(first.closed);
  }
  yield* TestClock.adjust(1000);
  const lostAccess = session.unauthorized();
  session.subject.tailnet(true);
  yield* TestClock.adjust(1000);
  let subscribed = false;
  if ((yield* Queue.size(session.openings)) > 0) {
    const recovered = yield* Queue.take(session.openings);
    yield* Queue.take(recovered.followed);
    subscribed = true;
  }
  yield* Scope.close(session.scope, Exit.void);
  return { lostAccess, hosts: session.hosts, subscribed };
});

it.effect(
  'a revoked route and an offline alternate recover before any socket has connected',
  () =>
    Effect.gen(function* () {
      expect(yield* mixedRecovery(false)).toEqual({
        lostAccess: 0,
        hosts: ['development.example.ts.net'],
        subscribed: true,
      });
    }),
);
it.effect(
  'an established revoked socket keeps retrying until its offline alternate recovers',
  () =>
    Effect.gen(function* () {
      const recovered = yield* mixedRecovery(true);
      expect(recovered.lostAccess).toBe(0);
      expect(recovered.hosts).toEqual([
        '192.168.1.2',
        'development.example.ts.net',
      ]);
      expect(recovered.subscribed).toBe(true);
    }),
);

const reconnectionFixture = Effect.gen(function* () {
  const serverScope = yield* Scope.Scope;
  const scope = yield* Scope.fork(serverScope, 'sequential');
  const openings =
    yield* Queue.make<Effect.Success<ReturnType<typeof socketPort>>>();
  return { serverScope, scope, openings };
});

it.effect(
  'probes a healthy live session on foreground without reopening it and releases its activity listener',
  () =>
    Effect.gen(function* () {
      const { serverScope, scope, openings } = yield* reconnectionFixture;
      const activity = activityFixture();
      let reconnects = 0;
      yield* createLiveUpdates(
        recordedSocket(serverScope, openings),
        yield* Effect.context(),
        {
          activity: activity.port,
        },
      )
        .connect({
          onNotice: () => {},
          onReady: () => {},
          onReconnect: () => {
            reconnects++;
          },
          onUnauthorized: () => {},
        })
        .pipe(Effect.provideService(Scope.Scope, scope));
      const first = yield* Queue.take(openings);
      yield* Queue.take(first.followed);
      activity.setActive(false);
      activity.setActive(true);
      yield* TestClock.adjust(1);
      expect(yield* Queue.size(first.closed)).toBe(0);
      expect(yield* Queue.size(openings)).toBe(0);
      expect(reconnects).toBe(0);
      yield* Queue.take(first.followed);
      yield* Scope.close(scope, Exit.void);
      yield* Queue.take(first.closed);
      expect(activity.subscribed()).toBe(false);
    }),
);

it.effect(
  'recovers a revoked socket through an authorized alternate route before reporting lost access',
  () =>
    Effect.gen(function* () {
      const { serverScope, scope, openings } = yield* reconnectionFixture;
      let recovered = 0;
      let revoked = 0;
      yield* createLiveUpdates(
        recordedSocket(serverScope, openings),
        yield* Effect.context(),
        {
          recoverUnauthorized: () =>
            Effect.sync(() => {
              recovered++;
              return true;
            }),
        },
      )
        .connect({
          onNotice: () => {},
          onReady: () => {},
          onReconnect: () => {},
          onUnauthorized: () => {
            revoked++;
          },
        })
        .pipe(Effect.provideService(Scope.Scope, scope));
      const first = yield* Queue.take(openings);
      yield* Queue.take(first.followed);
      first.disconnect(4001);
      yield* Queue.take(first.closed);
      yield* TestClock.adjust(500);
      const second = yield* Queue.take(openings);
      yield* Queue.take(second.followed);
      expect(recovered).toBe(1);
      expect(revoked).toBe(0);
      yield* Scope.close(scope, Exit.void);
    }),
);

it.effect(
  'an active network hint interrupts reconnect backoff without cancelling the replacement attempt',
  () =>
    Effect.gen(function* () {
      const scope = yield* Scope.fork(yield* Scope.Scope, 'sequential');
      const activity = activityFixture();
      let attempts = 0;
      const started = yield* Queue.make<void>();
      yield* createLiveUpdates(
        Effect.suspend(() => {
          attempts++;
          Queue.offerUnsafe(started, undefined);
          return attempts === 1
            ? Effect.fail(new RequestError({ status: 503, message: 'Offline' }))
            : Effect.never;
        }),
        undefined,
        {
          activity: activity.port,
        },
      )
        .connect({
          onNotice: () => {},
          onReady: () => {},
          onReconnect: () => {},
          onUnauthorized: () => {},
        })
        .pipe(Effect.provideService(Scope.Scope, scope));
      yield* Queue.take(started);
      yield* TestClock.adjust(100);
      activity.setActive(true);
      yield* TestClock.adjust(1);
      expect(attempts).toBe(2);
      yield* TestClock.adjust(20000);
      expect(attempts).toBe(2);
      yield* Scope.close(scope, Exit.void);
    }),
);

const observedSession = Effect.fn(function* (silentAttempts: number = 0) {
  const fixture = yield* reconnectionFixture;
  const activity = activityFixture();
  const ready = yield* Queue.make<boolean>();
  const refreshed = yield* Queue.make<void>();
  const context = yield* Effect.context();
  const diagnostics: LiveDiagnostic[] = [];
  let refreshes = 0;
  let attempts = 0;
  const port = createLiveUpdates(
    Effect.suspend(() => {
      attempts++;
      return recordedSocket(
        fixture.serverScope,
        fixture.openings,
        attempts > silentAttempts,
      );
    }),
    context,
    { activity: activity.port, diagnostic: (event) => diagnostics.push(event) },
  );
  const live = yield* port
    .connect({
      onNotice() {},
      onReady({ catchUp }) {
        Queue.offerUnsafe(ready, catchUp);
      },
      onReconnect() {
        refreshes++;
        Queue.offerUnsafe(refreshed, undefined);
      },
      onUnauthorized() {},
    })
    .pipe(Effect.provideService(Scope.Scope, fixture.scope));
  return {
    ...fixture,
    activity,
    ready,
    refreshed,
    diagnostics,
    live,
    port,
    refreshes: () => refreshes,
    attempts: () => attempts,
  };
});

const connectedSession = Effect.gen(function* () {
  const subject = yield* observedSession();
  const first = yield* Queue.take(subject.openings);
  yield* Queue.take(subject.ready);
  yield* Queue.take(first.followed);
  return { ...subject, first };
});

it.effect(
  'an operating system resume checks a healthy socket without refreshing reads',
  () =>
    Effect.gen(function* () {
      const subject = yield* connectedSession;
      subject.activity.resume();
      yield* Queue.take(subject.first.followed);
      yield* TestClock.adjust(1);
      expect(subject.refreshes()).toBe(0);
      expect(yield* Queue.size(subject.ready)).toBe(0);
      expect(subject.attempts()).toBe(1);
      expect(subject.port.state.value).toBe('connected');
      expect(yield* Queue.size(subject.first.closed)).toBe(0);
      yield* Scope.close(subject.scope, Exit.void);
    }),
);

it.effect(
  'waits for an unfocused app to become active before checking the socket after an operating system resume',
  () =>
    Effect.gen(function* () {
      const subject = yield* connectedSession;
      subject.activity.setActive(false);
      subject.activity.resume();
      yield* TestClock.adjust(1);
      expect(yield* Queue.size(subject.first.followed)).toBe(0);
      subject.activity.setActive(true);
      yield* Queue.take(subject.first.followed);
      yield* TestClock.adjust(1);
      expect({
        refreshes: subject.refreshes(),
        attempts: subject.attempts(),
      }).toEqual({ refreshes: 0, attempts: 1 });
      yield* Scope.close(subject.scope, Exit.void);
    }),
);

it.effect(
  'native suspension ignores ordinary activity hints until resume',
  () =>
    Effect.gen(function* () {
      const subject = yield* connectedSession;
      subject.activity.suspend();
      subject.activity.setActive(true);
      yield* TestClock.adjust(1);
      expect(yield* Queue.size(subject.first.followed)).toBe(0);
      subject.activity.resume();
      yield* Queue.take(subject.first.followed);
      expect(subject.attempts()).toBe(1);
      yield* Scope.close(subject.scope, Exit.void);
    }),
);

it.effect(
  'returning to the window after a long absence keeps every read while the session stays healthy',
  () =>
    Effect.gen(function* () {
      const subject = yield* connectedSession;
      const first = subject.first;
      subject.activity.setActive(false);
      yield* TestClock.adjust(60000);
      subject.activity.setActive(true);
      yield* Queue.take(first.followed);
      yield* TestClock.adjust(1);
      expect(subject.refreshes()).toBe(0);
      expect(yield* Queue.size(subject.ready)).toBe(0);
      expect(subject.diagnostics.map(({ event }) => event)).not.toContain(
        'Refreshed in place',
      );
      expect(subject.port.state.value).toBe('connected');
      expect(yield* Queue.size(first.closed)).toBe(0);
      expect(yield* Queue.size(subject.openings)).toBe(0);
      yield* Scope.close(subject.scope, Exit.void);
      expect(subject.port.state.value).toBe('idle');
    }),
);

it.effect(
  'stops reconnecting when the server sends a notice this version cannot read',
  () =>
    Effect.gen(function* () {
      const subject = yield* observedSession();
      const first = yield* Queue.take(subject.openings);
      yield* Queue.take(subject.ready);
      first.sendUnknownNotice();
      yield* Queue.take(first.closed);
      yield* TestClock.adjust(60_000);
      expect(subject.port.state.value).toBe('outdated');
      expect(yield* Queue.size(subject.openings)).toBe(0);
      yield* Scope.close(subject.scope, Exit.void);
    }),
);

it.effect('records a silent connected socket as a liveness timeout', () =>
  Effect.gen(function* () {
    const subject = yield* connectedSession;
    subject.first.silence();
    yield* TestClock.adjust(10000);
    yield* Queue.take(subject.first.closed);
    yield* TestClock.adjust(500);
    yield* Queue.take(subject.ready);
    expect(subject.diagnostics.map(({ event }) => event)).toEqual([
      'Connection attempt',
      'Server ready',
      'Connected',
      'Liveness timeout',
      'Retry scheduled',
      'Connection attempt',
      'Server ready',
      'Refreshed in place',
      'Connected',
    ]);
  }),
);

it.effect('records the close code and excludes untrusted close reasons', () =>
  Effect.gen(function* () {
    const subject = yield* connectedSession;
    subject.first.disconnect(1012, 'wss://example.test/api/live?ticket=secret');
    yield* TestClock.adjust(500);
    yield* Queue.take(subject.ready);
    expect(subject.diagnostics).toContainEqual({
      at: 0,
      event: 'Socket closed',
      code: 1012,
      reason: 'Reason withheld',
    });
    expect(JSON.stringify(subject.diagnostics)).not.toContain('secret');
  }),
);

it.effect(
  'keeps a responsive socket whose foreground check answers late without refreshing reads',
  () =>
    Effect.gen(function* () {
      const subject = yield* connectedSession;
      const first = subject.first;
      const subscription = {
        projects: ['11111111-1111-4111-8111-111111111111'],
        worktrees: [],
      } as const;
      subject.live.subscribe(subscription);
      expect(yield* Queue.take(first.followed)).toStrictEqual(subscription);
      first.holdFollowReply();
      subject.activity.resume();
      yield* Queue.take(first.followed);
      yield* TestClock.adjust(5000);
      expect(first.hasHeldReply()).toBe(true);
      expect(first.pongs()).toBe(2);
      first.holdFollowReply();
      yield* TestClock.adjust(5000);
      expect(subject.port.state.value).toBe('connected');
      expect(first.pongs()).toBe(3);
      expect(yield* Queue.size(first.closed)).toBe(0);
      expect(yield* Queue.take(first.followed)).toStrictEqual(subscription);
      first.releaseFollowReply();
      yield* TestClock.adjust(5000);
      expect(subject.port.state.value).toBe('connected');
      expect(subject.refreshes()).toBe(0);
      expect(subject.attempts()).toBe(1);
    }),
);

it.effect(
  'after a long absence replaces a silently dead session in three seconds',
  () =>
    Effect.gen(function* () {
      const subject = yield* connectedSession;
      subject.activity.setActive(false);
      yield* TestClock.adjust(12_000);
      subject.first.silence();
      subject.activity.setActive(true);
      yield* TestClock.adjust(2500);
      yield* Queue.take(subject.first.closed);
      yield* TestClock.adjust(500);
      expect(yield* Queue.take(subject.ready)).toBe(true);
      expect(subject.port.state.value).toBe('connected');
      yield* Scope.close(subject.scope, Exit.void);
    }),
);

it.effect(
  'replaces a silently dead session after the foreground round trip fails',
  () =>
    Effect.gen(function* () {
      const subject = yield* connectedSession;
      const first = subject.first;
      first.silence();
      subject.activity.setActive(false);
      subject.activity.setActive(true);
      yield* Queue.take(first.followed);
      yield* TestClock.adjust(10000);
      yield* Queue.take(first.closed);
      expect(subject.port.state.value).toBe('reconnecting');
      expect(first.pongs()).toBe(0);
      expect(yield* Queue.size(first.followed)).toBe(0);
      yield* TestClock.adjust(500);
      const second = yield* Queue.take(subject.openings);
      yield* Queue.take(subject.ready);
      expect(subject.port.state.value).toBe('connected');
      expect(yield* Queue.size(second.closed)).toBe(0);
      yield* Scope.close(subject.scope, Exit.void);
    }),
);

const unavailableAfterSilence = Effect.fn(function* (silentAttempts: number) {
  const subject = yield* observedSession(silentAttempts);
  const first = yield* Queue.take(subject.openings);
  yield* TestClock.adjust(10000);
  yield* Queue.take(first.closed);
  return subject;
});

it.effect('bounds an RPC session that never becomes ready', () =>
  Effect.gen(function* () {
    const subject = yield* unavailableAfterSilence(1);
    expect(subject.port.state.value).toBe('unavailable');
    subject.port.retry();
    yield* Queue.take(subject.ready);
    expect(subject.attempts()).toBe(2);
    expect(subject.diagnostics).toContainEqual({
      at: 10000,
      event: 'Ready timeout',
    });
    expect(subject.port.state.value).toBe('connected');
    yield* Scope.close(subject.scope, Exit.void);
  }),
);

it.effect('lets Try again abandon a first attempt that is still silent', () =>
  Effect.gen(function* () {
    const subject = yield* unavailableAfterSilence(2);
    expect(subject.port.state.value).toBe('unavailable');
    yield* TestClock.adjust(500);
    const second = yield* Queue.take(subject.openings);
    subject.port.retry();
    yield* Queue.take(second.closed);
    yield* Queue.take(subject.ready);
    expect(subject.attempts()).toBe(3);
    expect(subject.diagnostics).toContainEqual({
      at: 10500,
      event: 'Retry requested',
    });
    expect(subject.port.state.value).toBe('connected');
    yield* Scope.close(subject.scope, Exit.void);
  }),
);

it.effect(
  'keeps the reads that started with the page on a clean first connection and asks them to catch up after a reconnection',
  () =>
    Effect.gen(function* () {
      const subject = yield* observedSession();
      const first = yield* Queue.take(subject.openings);
      const clean = yield* Queue.take(subject.ready);
      first.disconnect(1006);
      yield* TestClock.adjust(500);
      const reconnected = yield* Queue.take(subject.ready);
      expect([clean, reconnected]).toEqual([false, true]);
      yield* Scope.close(subject.scope, Exit.void);
    }),
);

it.effect(
  'a first connection that arrives only after a failed attempt asks reads to catch up',
  () =>
    Effect.gen(function* () {
      const subject = yield* unavailableAfterSilence(1);
      subject.port.retry();
      expect(yield* Queue.take(subject.ready)).toBe(true);
      yield* Scope.close(subject.scope, Exit.void);
    }),
);

const readiness = Effect.fn(function* (
  port: ReturnType<typeof createLiveUpdates>,
  scope: Scope.Scope,
) {
  const ready = yield* Queue.make<boolean>();
  yield* port
    .connect({
      onNotice() {},
      onReady({ catchUp }) {
        Queue.offerUnsafe(ready, catchUp);
      },
      onReconnect() {},
      onUnauthorized() {},
    })
    .pipe(Effect.provideService(Scope.Scope, scope));
  return ready;
});

const firstConnection = Effect.fn(function* (
  serverRevision: number | 'unreported',
  readRevisions: readonly number[],
) {
  const { scope, serverScope, openings } = yield* reconnectionFixture;
  const port = createLiveUpdates(
    recordedSocket(serverScope, openings, true, serverRevision),
    yield* Effect.context(),
  );
  for (const revision of readRevisions) port.observeRevision(revision);
  return { port, scope, ready: yield* readiness(port, scope) };
});

const firstCatchUp = Effect.fn(function* (
  serverRevision: number | 'unreported',
  readRevisions: readonly number[],
) {
  const subject = yield* firstConnection(serverRevision, readRevisions);
  const catchUp = yield* Queue.take(subject.ready);
  yield* Scope.close(subject.scope, Exit.void);
  return catchUp;
});

it.effect(
  'a first connection keeps reads answered at the revision it subscribes at and catches up after one answered earlier',
  () =>
    Effect.gen(function* () {
      expect([
        yield* firstCatchUp(5, [5, 5]),
        yield* firstCatchUp(5, []),
        yield* firstCatchUp(5, [5, 4]),
      ]).toEqual([false, false, true]);
    }),
);

it.effect(
  'a first connection to a server that reports no revision asks reads to catch up',
  () =>
    Effect.gen(function* () {
      expect(yield* firstCatchUp('unreported', [5])).toBe(true);
    }),
);

it.effect(
  'a read answered before the first subscription but delivered after it asks reads to catch up once',
  () =>
    Effect.gen(function* () {
      const subject = yield* firstConnection(5, []);
      expect(yield* Queue.take(subject.ready)).toBe(false);
      subject.port.observeRevision(5);
      subject.port.observeRevision(6);
      expect(yield* Queue.size(subject.ready)).toBe(0);
      subject.port.observeRevision(4);
      subject.port.observeRevision(3);
      expect(yield* Queue.take(subject.ready)).toBe(true);
      expect(yield* Queue.size(subject.ready)).toBe(0);
      yield* Scope.close(subject.scope, Exit.void);
    }),
);

it.effect(
  'a later live session on the same connection asks reads to catch up',
  () =>
    Effect.gen(function* () {
      const subject = yield* connectedSession;
      yield* Scope.close(subject.scope, Exit.void);
      const later = yield* Scope.fork(subject.serverScope, 'sequential');
      const ready = yield* readiness(subject.port, later);
      expect(yield* Queue.take(ready)).toBe(true);
      yield* Scope.close(later, Exit.void);
    }),
);

it.effect(
  'reaches a healthy fifth route after four bounded unreachable routes',
  () =>
    Effect.gen(function* () {
      const { scope, serverScope, openings } = yield* reconnectionFixture;
      const probed = yield* Queue.make<string>();
      const routes = Array.from({ length: 5 }, (_, index) => ({
        address: `http://route-${index}.example`,
        credential: Redacted.make(`route-${index}`),
      }));
      const first = routes[0];
      if (!first) return yield* Effect.die('No preferred route');
      const remote = {
        ...first,
        environmentId: 'computer',
        name: 'Computer',
        alternateRoutes: routes.slice(1),
      };
      const routing = createRouteTransport(remote, (url, init) => {
        if (url.pathname === '/api/health')
          Queue.offerUnsafe(probed, url.hostname);
        if (url.hostname !== 'route-4.example')
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener(
              'abort',
              () => reject(init.signal?.reason),
              { once: true },
            );
          });
        return Promise.resolve(savedRouteResponse(url.pathname));
      });
      const port = remoteLiveUpdates(
        remote.address,
        routing.transport,
        () => recordedSocket(serverScope, openings),
        routing,
      );
      yield* port
        .connect({
          onNotice() {},
          onReady() {},
          onReconnect() {},
          onUnauthorized() {},
        })
        .pipe(Effect.provideService(Scope.Scope, scope));
      const seen: string[] = [];
      for (let index = 0; index < 4; index++) {
        seen.push(yield* Queue.take(probed));
        yield* TestClock.adjust(2500);
      }
      seen.push(yield* Queue.take(probed));
      expect(seen).toEqual([
        'route-0.example',
        'route-1.example',
        'route-2.example',
        'route-3.example',
        'route-4.example',
      ]);
      const opened = yield* Queue.take(openings);
      yield* Queue.take(opened.followed);
      expect(routing.active.value?.address).toBe('http://route-4.example');
      yield* Scope.close(scope, Exit.void);
    }),
);
