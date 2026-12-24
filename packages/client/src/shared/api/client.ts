import { PorcelainClientApi } from '@porcelain/contracts/shared';
import { Context, Effect, Layer, type Scope, Semaphore } from 'effect';
import { HttpApiClient } from 'effect/http-api';
import { Atom } from 'effect/reactivity';
import { BACKGROUND_REQUESTS } from '../../config/limits.ts';
import type { ConnectionError } from './connection-error.ts';
import type { RuntimeConnection } from './connection.ts';
import { requestEffect, transportLayer } from './effect-client.ts';
import type { RequestError } from './request-error.ts';

export type PorcelainApi = HttpApiClient.ForApi<typeof PorcelainClientApi>;

export type PorcelainRequest = <A, E, R>(
  use: (api: PorcelainApi) => Effect.Effect<A, E, R>,
  caller?: Scope.Scope,
) => Effect.Effect<A, E | ConnectionError | RequestError, R>;

const Background = Context.Reference('@porcelain/client/Background', {
  defaultValue: () => false,
});

export const inBackground = Effect.provideService(Background, true);

export const porcelainClient = Atom.family((connection: RuntimeConnection) => {
  class Client extends Context.Service<
    Client,
    { readonly request: PorcelainRequest }
  >()('@porcelain/client/HttpClient') {
    static readonly runtime = connection.atoms(
      Layer.effect(
        Client,
        Effect.gen(function* () {
          const api = yield* HttpApiClient.make(PorcelainClientApi);
          const slots = yield* Semaphore.make(BACKGROUND_REQUESTS);
          return {
            request: (use, caller) => {
              const answer = requestEffect(use(api), (work) =>
                connection.request(work, caller),
              );
              return Effect.flatMap(Background, (background) =>
                background ? slots.withPermit(answer) : answer,
              );
            },
          };
        }),
      ).pipe(Layer.provide(transportLayer(connection.transport))),
    );
  }
  return Client;
});

export const requestApi = Effect.fn('Client.requestApi')(function* <A, E, R>(
  connection: RuntimeConnection,
  request: (api: PorcelainApi) => Effect.Effect<A, E, R>,
) {
  const client = yield* porcelainClient(connection);
  return yield* client.request(request);
});
