import type { StatusActivity } from '@porcelain/client/access';
import { Effect } from 'effect';
import { Socket } from 'effect/socket';
import { liveUpdatesUrl } from '@porcelain/client/access/api';
import { createLiveUpdates, type LiveDiagnostic } from '@porcelain/client/live';
import { desktopLiveAddress } from './desktop';

export function webSocket(url: string) {
  return Socket.makeWebSocket(url).pipe(
    Effect.provideService(
      Socket.WebSocketConstructor,
      (address) => new WebSocket(address),
    ),
  );
}

export function sameOriginLiveUpdates(
  activity: StatusActivity,
  diagnostic: (event: LiveDiagnostic) => void,
  recoverUnauthorized: () => Effect.Effect<boolean>,
) {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const address =
    desktopLiveAddress() ??
    `${protocol}//${location.host}${liveUpdatesUrl({ query: {} })}`;
  return createLiveUpdates(webSocket(address), undefined, {
    activity,
    diagnostic,
    recoverUnauthorized,
  });
}
