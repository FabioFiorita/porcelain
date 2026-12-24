import { useAtomValue } from '@effect/atom-react';
import type { Atom } from 'effect/reactivity';
import type { RemoteStatus } from '@porcelain/client/access/rules';
import {
  localWritable,
  remoteWritable,
  type EnvironmentConnection,
} from '@porcelain/client/access';

export type Connection = EnvironmentConnection;

export type ConnectionContext = {
  connection: Connection;
  remoteStatus?: Atom.Atom<RemoteStatus> | undefined;
};

export function workspaceWriteAvailability({
  connection,
  remoteStatus,
}: ConnectionContext) {
  return remoteStatus
    ? remoteWritable(remoteStatus)
    : localWritable(connection);
}

export function useWorkspaceWriteBlock(context: ConnectionContext) {
  if (useAtomValue(workspaceWriteAvailability(context))) return undefined;
  return context.remoteStatus
    ? 'Computer is offline'
    : 'Porcelain is not answering';
}

export function requireConnection(connection: Connection | null): Connection {
  if (!connection) throw new Error('A connected environment is required');
  return connection;
}
