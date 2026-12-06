import { Option, Stream } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';
import type { RemoteStatus } from '@porcelain/client/access/rules';
import { useAtomValue } from '@effect/atom-react';
import {
  readRemoteConnectionStatus,
  type RemoteConnection,
} from '@porcelain/client/access';
import {
  collectWorktreeSnapshots,
  readInventory,
  readWorktreeSnapshot,
} from '@porcelain/client/projects';
import type { Remote } from '@porcelain/client/access/rules';
import type { Connection } from '@/shared/workspace/connection';
import {
  environmentRuntime,
  pairingPlatform,
  remoteConnectionState,
  useRemoteConnection,
} from '../store';

export function useRemoteStatus(remote: Remote) {
  const entry = useRemoteConnection(remote.environmentId);
  return useAtomValue(
    readRemoteConnectionStatus(pairingPlatform, remote, entry?.connection),
  );
}

const remoteEnvironment = Atom.family((connection: Connection) =>
  Atom.readable(
    (get) =>
      Option.getOrUndefined(AsyncResult.value(get(readInventory(connection))))
        ?.environment,
  ),
);
const noEnvironment = Atom.make(undefined);

export function useRemoteEnvironment(connection: Connection | undefined) {
  return useAtomValue(
    connection ? remoteEnvironment(connection) : noEnvironment,
  );
}

export function useRemoteName(remote: Remote, status: RemoteStatus) {
  const entry = useRemoteConnection(remote.environmentId);
  const environment = useRemoteEnvironment(entry?.connection);
  if (status.kind !== 'online') return remote.name;
  return environment?.name ?? status.name;
}

export const remoteConnectionStatus = Atom.family((environmentId: string) =>
  Atom.readable((get): RemoteStatus => {
    get.addFinalizer(remoteConnectionState.subscribe(() => get.refreshSelf()));
    const entry = remoteConnectionState.value.find(
      (candidate) => candidate.remote.environmentId === environmentId,
    );
    return entry
      ? get(
          readRemoteConnectionStatus(
            pairingPlatform,
            entry.remote,
            entry.connection,
          ),
        )
      : { kind: 'offline' };
  }),
);

export const shownRemoteWorkspace = Atom.family((_environmentId: string) =>
  Atom.make(false).pipe(Atom.keepAlive),
);

export const rememberRemoteWorkspace = Atom.family((environmentId: string) =>
  Atom.make((get) => get.set(shownRemoteWorkspace(environmentId), true)),
);

export const remoteWorktreeSnapshots = collectWorktreeSnapshots(
  Atom.family((computer: RemoteConnection) =>
    environmentRuntime
      .atom(Stream.unwrap(readWorktreeSnapshot(computer)))
      .pipe(Atom.setIdleTTL(0)),
  ),
);
