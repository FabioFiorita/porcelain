import type { EnvironmentConnection } from '../ports/connection-factory.ts';
import {
  Deferred,
  Effect,
  Layer,
  Option,
  Queue,
  Schedule,
  Stream,
} from 'effect';
import { AsyncResult, Atom, AtomRegistry } from 'effect/reactivity';
import { ENVIRONMENT_PROTOCOL } from '@porcelain/contracts/shared';
import {
  REMOTE_STATUS_REFRESH_MS,
  REMOTE_ROUTE_HEAD_START_MS,
  REMOTE_ROUTE_TIMEOUT_MS,
  REMOTE_STATUS_TIMEOUT_MS,
} from '../../../config/limits.ts';
import { mapRequestErrors } from '../../../shared/api/effect-client.ts';
import { RequestError } from '../../../shared/api/request-error.ts';
import {
  remoteTransport,
  type Transport,
} from '../../../shared/api/transport.ts';
import type { AccessPlatformValue } from '../ports/access-platform.ts';
import {
  connectionRoutes,
  readingConnectionNotice,
  remoteStatus,
  remoteWorktreeInterrupted,
  remoteWritesAvailable,
  sameRemoteConnection,
  type Remote,
  type ConnectionRoute,
  type RemoteAnswer,
  type RemoteStatus,
} from '../rules/remotes.ts';
import {
  reconnectNoticeRuntime,
  statusChanges,
  statusRuntime,
} from '../store/status.ts';
import { BootstrapClient } from '../../../shared/api/bootstrap-client.ts';

export function remoteStatusResult<E>(
  remote: Pick<Remote, 'environmentId'>,
  result: AsyncResult.AsyncResult<RemoteAnswer, E>,
): RemoteStatus {
  return AsyncResult.isFailure(result)
    ? { kind: 'offline' }
    : remoteStatus(remote, Option.getOrUndefined(AsyncResult.value(result)));
}

export function readRemoteEnvironment(
  transport: Transport,
  environmentId: string,
): Effect.Effect<RemoteAnswer> {
  return Effect.gen(function* () {
    const api = yield* BootstrapClient;
    const environment = yield* mapRequestErrors(
      api.publicAccess.readEnvironment(),
    ).pipe(
      Effect.catchTag('ConnectionError', (error) =>
        mapRequestErrors(api.session.readSession()).pipe(
          Effect.andThen(Effect.fail(error)),
        ),
      ),
    );
    if (
      environment.environmentId === environmentId &&
      environment.protocol === ENVIRONMENT_PROTOCOL
    )
      yield* mapRequestErrors(api.session.readSession());
    return { kind: 'described' as const, environment };
  }).pipe(
    Effect.provide(BootstrapClient.layer(transport)),
    Effect.catch((error) =>
      Effect.succeed<RemoteAnswer>(
        error instanceof RequestError && error.status === 401
          ? { kind: 'unauthorized' }
          : { kind: 'unreachable' },
      ),
    ),
    Effect.timeoutOption(REMOTE_STATUS_TIMEOUT_MS),
    Effect.map((result) =>
      Option.getOrElse(result, (): RemoteAnswer => ({ kind: 'unreachable' })),
    ),
  );
}

export function revalidateRemoteStatus(
  platform: AccessPlatformValue,
  remote: Remote,
) {
  statusChanges(platform.send).set({ remote, revision: Symbol() });
}

const readRemoteRoute = Effect.fn('Environments.readVerifiedRoute')(function* (
  route: ConnectionRoute,
  environmentId: string,
  send: AccessPlatformValue['send'],
) {
  const transport = remoteTransport(route.address, route.credential, send);
  return yield* Effect.gen(function* () {
    const api = yield* BootstrapClient;
    const health = yield* mapRequestErrors(api.publicAccess.readHealth());
    if (health.environmentId !== environmentId)
      return { kind: 'foreign' as const };
    return yield* readRemoteEnvironment(transport, environmentId);
  }).pipe(
    Effect.provide(BootstrapClient.layer(transport)),
    Effect.catch(() => Effect.succeed<RemoteAnswer>({ kind: 'unreachable' })),
  );
});

export const readRemoteRoutes = Effect.fn('Environments.readRoutes')(function* (
  remote: Remote,
  routes: readonly ConnectionRoute[],
  send: AccessPlatformValue['send'],
) {
  const probe = (route: ConnectionRoute) =>
    readRemoteRoute(route, remote.environmentId, send).pipe(
      Effect.timeoutOption(REMOTE_ROUTE_TIMEOUT_MS),
      Effect.map((result) => ({
        route,
        answer: Option.getOrElse(result, (): RemoteAnswer => ({
          kind: 'unreachable',
        })),
      })),
    );
  const online = ({ answer }: { answer: RemoteAnswer }) =>
    remoteStatus(remote, answer).kind === 'online';
  const scan = (candidates: readonly ConnectionRoute[]) =>
    Stream.fromIterable(candidates).pipe(
      Stream.mapEffect(probe),
      Stream.takeUntil(online),
    );
  const [preferred, ...alternates] = routes;
  let checks = scan(routes);
  if (preferred && alternates.length > 0) {
    const preferredFailed = yield* Deferred.make<void>();
    const first = Stream.fromEffect(
      probe(preferred).pipe(
        Effect.tap((result) =>
          online(result)
            ? Effect.void
            : Deferred.succeed(preferredFailed, undefined),
        ),
      ),
    );
    const fallback = Stream.fromEffect(
      Effect.raceFirst(
        Deferred.await(preferredFailed),
        Effect.sleep(REMOTE_ROUTE_HEAD_START_MS),
      ),
    ).pipe(Stream.flatMap(() => scan(alternates)));
    checks = Stream.merge(first, fallback).pipe(Stream.takeUntil(online));
  }
  const results = yield* Stream.runCollect(checks);
  return {
    matched: results.find(online),
    answers: new Map(results.map(({ route, answer }) => [route, answer])),
  };
});

type CheckedConnection = Pick<
  EnvironmentConnection,
  'liveUpdates' | 'routeChecks'
>;

const statusAtoms = Atom.family(
  ({
    platform,
    remote,
    connection,
  }: {
    platform: AccessPlatformValue;
    remote: Remote;
    connection: CheckedConnection | undefined;
  }) => {
    const settled = () =>
      connection?.liveUpdates.state.value === 'connected' &&
      connection.routeChecks?.preferred() === true;
    const { send, statusActivity } = platform;
    return statusRuntime(platform)(Layer.empty)
      .atom(() => {
        let pending = false;
        let wasActive = false;
        let suspended = false;
        let previous: RemoteAnswer | undefined;
        const activity = Stream.callback<boolean>(
          (events) =>
            Effect.gen(function* () {
              const changed = (event?: 'suspend' | 'resume') => {
                if (event) suspended = event === 'suspend';
                const active =
                  !suspended && (statusActivity?.isActive() ?? true);
                const resumed = active && !wasActive;
                wasActive = active;
                if (!active || resumed || !pending)
                  Queue.offerUnsafe(events, active);
              };
              yield* Effect.acquireRelease(
                Effect.sync(() => {
                  const unsubscribeActivity =
                    statusActivity?.subscribe(changed);
                  const unsubscribeChanges = statusChanges(send).subscribe(
                    () => {
                      const change = statusChanges(send).value;
                      if (change && sameRemoteConnection(change.remote, remote))
                        changed();
                    },
                  );
                  return () => {
                    unsubscribeActivity?.();
                    unsubscribeChanges?.();
                  };
                }),
                (unsubscribe) => Effect.sync(unsubscribe),
              );
              changed();
            }),
          { bufferSize: 1, strategy: 'sliding' },
        );
        const probe = Effect.gen(function* () {
          pending = true;
          const routes = connectionRoutes(remote);
          const { matched, answers } = yield* readRemoteRoutes(
            remote,
            routes,
            send,
          );
          connection?.routeChecks?.checked(matched?.route);
          const answer = matched?.answer ??
            routes
              .map((route) => answers.get(route))
              .findLast(
                (answer) =>
                  answer !== undefined && answer.kind !== 'unreachable',
              ) ?? { kind: 'unreachable' as const };
          previous = answer;
          return answer;
        }).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              pending = false;
            }),
          ),
        );
        return activity.pipe(
          Stream.switchMap((active) => {
            if (!active) return Stream.never;
            let asked = false;
            return Stream.suspend(() => {
              if (asked && settled()) return Stream.empty;
              asked = true;
              return previous?.kind === 'unreachable'
                ? Stream.concat(
                    Stream.make({ kind: 'reconnecting' } as const),
                    Stream.fromEffect(probe),
                  )
                : Stream.fromEffect(probe);
            }).pipe(Stream.repeat(Schedule.spaced(REMOTE_STATUS_REFRESH_MS)));
          }),
        );
      })
      .pipe(Atom.setIdleTTL(0));
  },
);

export function readRemoteStatus(
  platform: AccessPlatformValue,
  remote: Remote,
  connection?: CheckedConnection,
) {
  return statusAtoms({ platform, remote, connection });
}

const connectionStatusAtoms = Atom.family(
  ({
    platform,
    remote,
    connection,
  }: {
    platform: AccessPlatformValue;
    remote: Remote;
    connection: CheckedConnection | undefined;
  }) =>
    Atom.readable((get): RemoteStatus => {
      const state = connection?.liveUpdates.state;
      if (state) get.addFinalizer(state.subscribe(() => get.refreshSelf()));
      const status = remoteStatusResult(
        remote,
        get(readRemoteStatus(platform, remote, connection)),
      );
      if (state?.value === 'outdated')
        return { kind: 'incompatible', update: 'app' };
      if (status.kind === 'incompatible') return status;
      if (state?.value === 'connected')
        return status.kind === 'online'
          ? status
          : { kind: 'online', name: remote.name };
      if (state?.value === 'unauthorized') return { kind: 'needs-pairing' };
      if (status.kind === 'other-server') return status;
      if (state?.value === 'unavailable') return { kind: 'offline' };
      if (state?.value === 'reconnecting') return { kind: 'reconnecting' };
      if (state?.value === 'connecting')
        return status.kind === 'offline' ? status : { kind: 'checking' };
      return status;
    }),
);

export function readRemoteConnectionStatus(
  platform: AccessPlatformValue,
  remote: Remote,
  connection: CheckedConnection | undefined,
) {
  return connectionStatusAtoms({ platform, remote, connection });
}

const interruption = Atom.family((status: Atom.Atom<RemoteStatus>) =>
  status.pipe(Atom.map(({ kind }) => remoteWorktreeInterrupted(kind))),
);

export const remoteWorkspaceNotice = Atom.family(
  (status: Atom.Atom<RemoteStatus>) =>
    reconnectNoticeRuntime(Layer.empty)
      .atom((get) =>
        AtomRegistry.toStream(get.registry, interruption(status)).pipe(
          Stream.switchMap((interrupted) =>
            interrupted
              ? Stream.concat(
                  Stream.make(false),
                  Stream.fromEffect(Effect.as(Effect.sleep('2 seconds'), true)),
                )
              : Stream.make(false),
          ),
        ),
      )
      .pipe(
        Atom.map((result) => AsyncResult.getOrElse(result, () => false)),
        Atom.setIdleTTL(0),
      ),
);

export const readingConnection = Atom.family(
  (status: Atom.Atom<RemoteStatus>) =>
    Atom.readable((get) => {
      const notice = readingConnectionNotice(get(status));
      return notice &&
        (!notice.interrupted || get(remoteWorkspaceNotice(status)))
        ? notice
        : undefined;
    }),
);

export const remoteWritable = Atom.family((status: Atom.Atom<RemoteStatus>) =>
  status.pipe(Atom.map(remoteWritesAvailable)),
);

export const remoteWriteGuard = Atom.family((status: Atom.Atom<RemoteStatus>) =>
  Atom.writable(
    () => undefined,
    (ctx, request: { readonly write: () => void }) => {
      if (remoteWritesAvailable(ctx.get(status))) request.write();
    },
  ),
);
