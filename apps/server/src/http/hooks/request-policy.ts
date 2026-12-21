import { Effect } from 'effect';
import type { HttpServerResponse } from 'effect/http';
import { HttpRouter } from 'effect/http';

export function requestPolicy<A, E, R>(
  before: Effect.Effect<A, E, R>,
  after: (
    response: HttpServerResponse.HttpServerResponse,
    admitted: A,
  ) => Effect.Effect<
    HttpServerResponse.HttpServerResponse,
    E,
    R
  > = Effect.succeed,
) {
  return HttpRouter.middleware((app) =>
    Effect.gen(function* () {
      const admitted = yield* before;
      return yield* after(yield* app, admitted);
    }),
  );
}
