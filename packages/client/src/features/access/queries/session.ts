import { Effect, Schema } from 'effect';
import { Atom } from 'effect/reactivity';
import type { Transport } from '../../../shared/api/transport.ts';
import { ConnectionError } from '../../../shared/api/connection-error.ts';
import { AUTHENTICATION_REQUIRED } from '@porcelain/contracts/shared';
import {
  isUnauthorizedRequest,
  RequestError,
} from '../../../shared/api/request-error.ts';
import { mapRequestErrors } from '../../../shared/api/effect-client.ts';
import {
  BootstrapClient,
  bootstrapRuntime,
} from '../../../shared/api/bootstrap-client.ts';
import type { BrowserSession } from '../rules/browser-session.ts';

const restore = Effect.fn('BrowserSession.restore')(
  function* () {
    const api = yield* BootstrapClient;
    const principal = yield* mapRequestErrors(api.session.readSession());
    const inventory = yield* mapRequestErrors(api.projects.readInventory());
    return { principal, inventory } satisfies BrowserSession;
  },
  Effect.catch((error) =>
    error instanceof RequestError && error.status === 401
      ? Effect.succeed(null)
      : Effect.fail(
          error instanceof RequestError || Schema.isSchemaError(error)
            ? new ConnectionError({
                message:
                  'Could not reach Porcelain to restore this browser session.',
                cause: error,
              })
            : error,
        ),
  ),
);

export type BrowserAccess =
  | { readonly kind: 'paired' }
  | { readonly kind: 'ended'; readonly reason: string | undefined };

export const readBrowserAccess = (transport: Transport) =>
  Effect.gen(function* () {
    const api = yield* BootstrapClient;
    yield* mapRequestErrors(api.session.readSession());
    return { kind: 'paired' } satisfies BrowserAccess;
  }).pipe(
    Effect.provide(BootstrapClient.layer(transport)),
    Effect.catch((error) =>
      Effect.succeed<BrowserAccess>(
        isUnauthorizedRequest(error)
          ? {
              kind: 'ended',
              reason:
                error.message === AUTHENTICATION_REQUIRED
                  ? undefined
                  : error.message,
            }
          : { kind: 'paired' },
      ),
    ),
  );

export const readBrowserSession = Atom.family((transport: Transport) =>
  bootstrapRuntime(transport).atom(restore()),
);
