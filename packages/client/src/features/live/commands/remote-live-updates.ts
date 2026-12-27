import { LIVE_CONNECT_TIMEOUT_MS } from '../../../config/limits.ts';
import type { StatusActivity } from '../../access/ports/status-activity.ts';
import type { createRouteTransport } from '../../access/store/route-transport.ts';
import { Cause, Clock, Effect, Exit } from 'effect';
import { Socket } from 'effect/socket';
import { liveUpdatesUrl } from '../../access/api.ts';
import { BootstrapClient } from '../../../shared/api/bootstrap-client.ts';
import { mapRequestErrors } from '../../../shared/api/effect-client.ts';
import type { Transport } from '../../../shared/api/transport.ts';
import { createLiveUpdates, socketReason } from './live-updates.ts';
import type { LiveDiagnostic } from '../rules/diagnostics.ts';
import { RequestError } from '../../../shared/api/request-error.ts';

function refusedByServer(cause: Cause.Cause<unknown>) {
  const reason = socketReason(Cause.squash(cause));
  return reason?._tag === 'SocketCloseError' && reason.code >= 4000;
}

function silent(cause: Cause.Cause<unknown>) {
  const error = Cause.squash(cause);
  return (
    Cause.isTimeoutError(error) ||
    socketReason(error)?._tag === 'SocketReadError'
  );
}

export function remoteLiveUpdates(
  address: string,
  transport: Transport,
  socket: (url: string) => Effect.Effect<Socket.Socket>,
  routing?: ReturnType<typeof createRouteTransport>,
  activity?: StatusActivity,
  diagnostic?: (event: LiveDiagnostic) => void,
) {
  let previousAddress: string | undefined;
  const open = Effect.gen(function* () {
    const route = routing ? yield* routing.select() : undefined;
    if (route) {
      if (previousAddress !== undefined && previousAddress !== route.address) {
        const at = yield* Clock.currentTimeMillis;
        diagnostic?.({ event: 'Connection route changed', at });
      }
      previousAddress = route.address;
    }
    let delivered = false;
    if (route && routing)
      yield* Effect.addFinalizer((exit) =>
        Effect.sync(() => {
          if (Exit.isSuccess(exit) || Cause.hasInterrupts(exit.cause)) return;
          if (!delivered || refusedByServer(exit.cause)) routing.failed(route);
          else if (silent(exit.cause)) routing.reset();
        }),
      );
    const opened = yield* Effect.gen(function* () {
      const { ticket } = yield* Effect.gen(function* () {
        const api = yield* BootstrapClient;
        return yield* mapRequestErrors(api.session.issueLiveTicket());
      }).pipe(
        Effect.provide(
          BootstrapClient.layer(
            route && routing ? routing.transportFor(route) : transport,
          ),
        ),
      );
      const origin = new URL(route?.address ?? address);
      const protocol = origin.protocol === 'https:' ? 'wss:' : 'ws:';
      return yield* socket(
        `${protocol}//${origin.host}${liveUpdatesUrl({ query: { ticket } })}`,
      );
    }).pipe(Effect.timeout(LIVE_CONNECT_TIMEOUT_MS));
    return Socket.make({
      writer: opened.writer,
      reader: Effect.map(opened.reader, (reader) => ({
        ...reader,
        pull: Effect.tap(reader.pull, () =>
          Effect.sync(() => {
            delivered = true;
          }),
        ),
      })),
    });
  });
  return createLiveUpdates(open, undefined, {
    ...(activity ? { activity } : {}),
    ...(diagnostic ? { diagnostic } : {}),
    ...(routing
      ? {
          recoverUnauthorized: () =>
            routing.select().pipe(
              Effect.match({
                onSuccess: () => true,
                onFailure: (error) =>
                  !(error instanceof RequestError && error.status === 401),
              }),
            ),
        }
      : {}),
  });
}
