import { Effect, Option, Stream } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';
import { requestApi } from '../../../shared/api/client.ts';
import type { RuntimeConnection } from '../../../shared/api/connection.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import type { EnvironmentConnection } from '../ports/connection-factory.ts';
import type { RemoteStatus } from '../rules/remotes.ts';
import { remoteWorkspaceNotice } from './environments.ts';

type LocalConnection = RuntimeConnection &
  Pick<EnvironmentConnection, 'liveUpdates'>;

const liveState = Atom.family((connection: LocalConnection) =>
  Atom.readable((get) => {
    const { state } = connection.liveUpdates;
    get.addFinalizer(state.subscribe(() => get.refreshSelf()));
    return state.value;
  }),
);

const status = Atom.family((connection: LocalConnection) =>
  liveState(connection).pipe(
    Atom.map((state): RemoteStatus =>
      state === 'reconnecting' || state === 'unavailable'
        ? { kind: 'reconnecting' }
        : { kind: 'online', name: '' },
    ),
  ),
);

const reconnecting = Atom.family((connection: LocalConnection) =>
  Atom.readable(
    (get) =>
      get(status(connection)).kind === 'reconnecting' &&
      get(remoteWorkspaceNotice(status(connection))),
  ),
);

const serverReplaced = Atom.family((connection: LocalConnection) =>
  clientRuntime(connection)
    .atom((get) =>
      get.stream(liveState(connection)).pipe(
        Stream.filter((state) => state === 'connected'),
        Stream.mapEffect(() =>
          requestApi(connection, (api) =>
            api.publicAccess.readEnvironment(),
          ).pipe(Effect.option),
        ),
        Stream.filter(Option.isSome),
        Stream.map(({ value }) => value.version),
        Stream.mapAccum(
          (): { readonly opened?: string | undefined } | undefined => undefined,
          (first, version) => {
            const kept = first ?? { opened: version };
            return [kept, [kept.opened !== version]];
          },
        ),
      ),
    )
    .pipe(Atom.setIdleTTL(0)),
);

export type LocalConnectionNotice = 'reconnecting' | 'updated';

export const localConnectionNotice = Atom.family(
  (connection: LocalConnection) =>
    Atom.readable((get): LocalConnectionNotice | undefined => {
      const replaced = AsyncResult.getOrElse(
        get(serverReplaced(connection)),
        () => false,
      );
      if (get(liveState(connection)) === 'outdated' || replaced)
        return 'updated';
      return get(reconnecting(connection)) ? 'reconnecting' : undefined;
    }),
);

export const localWritable = Atom.family((connection: LocalConnection) =>
  Atom.readable(
    (get) =>
      !(
        get(liveState(connection)) === 'reconnecting' &&
        get(reconnecting(connection))
      ),
  ),
);
