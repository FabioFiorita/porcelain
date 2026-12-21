import { Effect } from 'effect';
import { HttpServerResponse } from 'effect/http';
import { LIVE_REVISION_HEADER } from '@porcelain/contracts/access';
import type { LiveRevision } from '../../ports/live-revision.ts';
import { requestPolicy } from './request-policy.ts';

export function stampLiveRevision<E, R>(
  liveRevision: Pick<LiveRevision, 'current'>,
  admit: Effect.Effect<void, E, R>,
) {
  return requestPolicy(
    admit.pipe(Effect.andThen(liveRevision.current())),
    (response, revision) =>
      Effect.succeed(
        HttpServerResponse.setHeader(
          response,
          LIVE_REVISION_HEADER,
          String(revision),
        ),
      ),
  );
}
