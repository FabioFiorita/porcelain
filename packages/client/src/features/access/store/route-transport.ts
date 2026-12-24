import { Clock, Effect, Option, Result, Semaphore } from 'effect';
import { AtomRef } from 'effect/reactivity';
import { ConnectionError } from '../../../shared/api/connection-error.ts';
import {
  remoteTransport,
  type Transport,
} from '../../../shared/api/transport.ts';
import {
  connectionRoutes,
  connectionRouteName,
  type Remote,
  type ConnectionRoute,
} from '../rules/remotes.ts';
import {
  RequestError,
  SAVED_CONNECTION_REJECTED,
  savedConnectionRefused,
} from '../../../shared/api/request-error.ts';
import { readRemoteRoutes } from '../queries/environments.ts';
import type { AccessPlatformValue } from '../ports/access-platform.ts';

export function createRouteTransport(
  remote: Remote,
  send: AccessPlatformValue['send'],
  clock: Clock.Clock = Effect.runSync(Clock.Clock),
) {
  const active = AtomRef.make<ConnectionRoute | undefined>(undefined);
  const routes = connectionRoutes(remote);
  const failedRoutes = new Map<string, 'refused' | 'failed'>();
  let returning: string | undefined;
  const reset = () => {
    failedRoutes.clear();
    active.set(undefined);
  };
  const failed = (
    route: ConnectionRoute,
    reason: 'refused' | 'failed' = 'failed',
  ) => {
    failedRoutes.set(route.address, reason);
    if (returning === route.address) returning = undefined;
    if (active.value?.address === route.address) active.set(undefined);
  };
  const rank = (route: ConnectionRoute) =>
    routes.findIndex(({ address }) => address === route.address);
  const checked = (answered: ConnectionRoute | undefined) => {
    const current = active.value;
    if (!answered || !current || rank(answered) >= rank(current)) {
      returning = undefined;
      return;
    }
    if (returning !== answered.address) {
      returning = answered.address;
      return;
    }
    returning = undefined;
    failedRoutes.delete(answered.address);
    active.set(answered);
  };
  const gate = Semaphore.makeUnsafe(1);
  const select = Effect.fn('RemoteRoute.select')(() =>
    Effect.gen(function* () {
      if (active.value) return active.value;
      if (routes.every((route) => failedRoutes.has(route.address)))
        failedRoutes.clear();
      const { matched, answers } = yield* readRemoteRoutes(
        remote,
        routes.filter((route) => !failedRoutes.has(route.address)),
        send,
      );
      if (matched) {
        active.set(matched.route);
        return matched.route;
      }
      const refused = routes.every(
        (route) =>
          failedRoutes.get(route.address) === 'refused' ||
          answers.get(route)?.kind === 'unauthorized',
      );
      failedRoutes.clear();
      if (refused)
        return yield* Effect.fail(
          new RequestError({
            status: 401,
            message: SAVED_CONNECTION_REJECTED,
          }),
        );
      return yield* Effect.fail(
        new ConnectionError({
          message:
            'None of this computer’s saved connections could be reached and authorized.',
        }),
      );
    }).pipe(Semaphore.withPermit(gate)),
  );
  const transportFor = (route: ConnectionRoute) =>
    remoteTransport(route.address, route.credential, send);
  const transport: Transport = async (path, init) => {
    const options = { ...(init?.signal ? { signal: init.signal } : {}) };
    const route = await Effect.runPromise(
      select().pipe(
        Effect.catchTag('ConnectionError', (error) =>
          Effect.fail(
            new ConnectionError({
              message: error.message,
              cause: error,
              sent: false,
            }),
          ),
        ),
        Effect.provideService(Clock.Clock, clock),
      ),
      options,
    );
    const read =
      init?.method === undefined ||
      init.method === 'GET' ||
      init.method === 'HEAD';
    const sendRoute = async (selected: ConnectionRoute) => {
      try {
        const response = await transportFor(selected)(path, init);
        if (response.status === 401) failed(selected, 'refused');
        return response;
      } catch (error) {
        if (!init?.signal?.aborted) failed(selected);
        throw error;
      }
    };
    let response: Response;
    try {
      response = await sendRoute(route);
    } catch (error) {
      if (!read || init?.signal?.aborted || routes.length === 1) throw error;
      const fallback = await Effect.runPromise(
        select().pipe(Effect.provideService(Clock.Clock, clock)),
        options,
      );
      if (fallback.address === route.address) throw error;
      return sendRoute(fallback);
    }
    if (response.status !== 401 || routes.length === 1) return response;
    if (!read) {
      const next = await Effect.runPromise(
        select().pipe(Effect.result, Effect.provideService(Clock.Clock, clock)),
        options,
      );
      if (Result.isFailure(next) && next.failure instanceof RequestError)
        throw next.failure;
      throw savedConnectionRefused(
        connectionRouteName(route, routes),
        Result.isSuccess(next) && next.success.address !== route.address
          ? connectionRouteName(next.success, routes)
          : undefined,
      );
    }
    const fallback = await Effect.runPromise(
      select().pipe(Effect.option, Effect.provideService(Clock.Clock, clock)),
      options,
    );
    return Option.isSome(fallback) && fallback.value.address !== route.address
      ? sendRoute(fallback.value)
      : response;
  };

  return {
    active,
    checks: {
      checked,
      preferred: () => active.value?.address === remote.address,
    },
    reset,
    failed,
    select,
    transport,
    transportFor,
  };
}
