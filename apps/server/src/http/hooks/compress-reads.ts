import { Effect } from 'effect';
import { HttpMiddleware, HttpPlatform, HttpRouter } from 'effect/http';

const compress = HttpMiddleware.compression();

export const compressReads = HttpRouter.middleware(
  Effect.map(
    HttpPlatform.HttpPlatform,
    (platform) => (app) =>
      compress(app).pipe(
        Effect.provideService(HttpPlatform.HttpPlatform, platform),
      ),
  ),
);
