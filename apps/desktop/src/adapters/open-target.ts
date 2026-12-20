import { Effect, FileSystem, Schema } from 'effect';
import { HttpApiClient } from 'effect/http-api';
import {
  openTargetResponseSchema,
  ProjectsApi,
  type OpenTarget,
} from '@porcelain/contracts/projects';
import { DesktopError } from '../errors/desktop-error.ts';
import { forwardedRequestHeaders } from '../rules/app-request.ts';
import type { OpenLink } from '../rules/open-link.ts';

const refusal = Schema.Struct({ message: Schema.String });

export const resolveOpenLink = Effect.fn('resolveOpenLink')(function* (
  link: OpenLink,
  server: { address: string; credential: string },
  fetch: (url: string, init: RequestInit) => Promise<Response>,
): Effect.fn.Return<OpenTarget, DesktopError, FileSystem.FileSystem> {
  if (link.kind === 'worktree') return link.target;
  const fs = yield* FileSystem.FileSystem;
  const query =
    link.kind === 'path'
      ? {
          path: yield* fs
            .realPath(link.path)
            .pipe(Effect.orElseSucceed(() => link.path)),
        }
      : { pullRequest: link.link };
  const address = new URL(
    HttpApiClient.urlBuilder(ProjectsApi).projects.resolveOpenTarget({
      query,
    }),
    server.address,
  ).href;
  const failed = (cause: unknown) =>
    new DesktopError({
      message: 'Porcelain could not reach its local server.',
      cause,
    });
  const response = yield* Effect.tryPromise({
    try: () =>
      fetch(address, {
        headers: forwardedRequestHeaders(
          new Headers({ accept: 'application/json' }),
          server,
        ),
      }),
    catch: failed,
  });
  const body: unknown = yield* Effect.tryPromise({
    try: () => response.json(),
    catch: failed,
  });
  if (!response.ok)
    return yield* new DesktopError({
      message: Schema.is(refusal)(body)
        ? body.message
        : 'Porcelain could not open that link.',
    });
  return yield* Schema.decodeUnknownEffect(openTargetResponseSchema)(body).pipe(
    Effect.mapError(failed),
  );
});
