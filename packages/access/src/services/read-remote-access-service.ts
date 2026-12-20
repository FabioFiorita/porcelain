import { Effect, Context, Layer } from 'effect';
import type { WaysInSnapshot } from '../models/ways-in.ts';
import {
  NetworkAddressReader,
  RemoteAccessStore,
  RouteStateStore,
} from '../ports/remote-access.ts';
import { RuntimeStatusReader } from '../ports/service-update.ts';
import { localNetwork } from '../rules/local-network.ts';
import { remoteAccessView } from '../rules/remote-access.ts';
import { waysInFingerprint } from '../rules/ways-in.ts';

export class ReadRemoteAccessService extends Context.Service<
  ReadRemoteAccessService,
  { readonly execute: () => Effect.Effect<WaysInSnapshot, never> }
>()('@porcelain/access/ReadRemoteAccessService') {
  static readonly layer = Layer.effect(
    ReadRemoteAccessService,
    Effect.gen(function* () {
      const remoteAccess = yield* RemoteAccessStore;
      const routeStates = yield* RouteStateStore;
      const runtimeStatusReader = yield* RuntimeStatusReader;
      const networkAddresses = yield* NetworkAddressReader;

      return {
        execute: Effect.fn('ReadRemoteAccessService.execute')(
          function* (): Effect.fn.Return<WaysInSnapshot, never> {
            const here = localNetwork(
              networkAddresses.list(),
              yield* networkAddresses.defaultRoutes(),
            );
            const settings = yield* remoteAccess.read();
            return {
              remote: remoteAccessView(
                settings,
                routeStates.read(),
                runtimeStatusReader.current().address,
                here,
              ),
              fingerprint: waysInFingerprint(settings, here),
            };
          },
        ),
      };
    }),
  );
}
