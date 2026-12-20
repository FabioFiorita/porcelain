import { Effect, Layer } from 'effect';
import { openRemoteConnection } from '@porcelain/client/live';
import {
  AccessPlatform,
  revalidateRemoteStatus,
  RemoteConnectionFactory,
} from '@porcelain/client/access';
import { mobileSocket } from './live-socket';
import { secureRandomLayer } from './secure-random';
import { REQUEST_TIMEOUT_MS } from '../../config/limits';
import { demoRemote } from './demo-data';
import { openDemoConnection } from './demo-connection';

export function remoteConnectionFactoryLayer(memoMap: Layer.MemoMap) {
  return Layer.effect(
    RemoteConnectionFactory,
    Effect.gen(function* () {
      const platform = yield* AccessPlatform;
      return RemoteConnectionFactory.of({
        open: (remote) =>
          Effect.acquireRelease(
            Effect.sync(() =>
              remote.environmentId === demoRemote.environmentId &&
              remote.address === demoRemote.address
                ? openDemoConnection(remote, memoMap)
                : openRemoteConnection(
                    {
                      ...remote,
                      send: platform.send,
                      ...(platform.statusActivity
                        ? { activity: platform.statusActivity }
                        : {}),
                      socket: mobileSocket,
                      onStatusChange: () =>
                        revalidateRemoteStatus(platform, remote),
                      timeoutMs: REQUEST_TIMEOUT_MS,
                    },
                    secureRandomLayer,
                    memoMap,
                  ),
            ),
            (connection) => Effect.promise(() => connection.close()),
          ),
      });
    }),
  );
}
