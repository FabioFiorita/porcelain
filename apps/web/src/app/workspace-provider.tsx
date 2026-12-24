import type { RemoteConnection } from '@porcelain/client/access';
import { unsentStorage } from '@porcelain/client/unsent';
import { useAtomInitialValues, useAtomMount } from '@effect/atom-react';
import type { ReactNode } from 'react';
import {
  browserUnsentStorage,
  useLocalConnection,
  useLocalConnectionNotice,
  useRestoreEnvironments,
  useRemoteConnections,
  useSignOutWhenUnauthorized,
} from '@/features/access/index';
import { useUnsavedDraftsGuard } from '@/features/files/index';
import { useLiveQueries } from '@/features/live/index';
import { typingGuard } from '@/shared/adapters/keys';
import { desktopShell } from '@/shared/shell';

function RemoteLive({ remote }: { remote: RemoteConnection }) {
  useLiveQueries(remote.connection);
  return null;
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  useAtomInitialValues([[unsentStorage, browserUnsentStorage]]);
  useAtomMount(typingGuard);
  useRestoreEnvironments();
  const connection = useLocalConnection();
  const remotes = useRemoteConnections();
  useUnsavedDraftsGuard(
    connection,
    connection
      ? [
          connection.environmentId,
          ...remotes.map((remote) => remote.remote.environmentId),
        ]
      : [],
  );
  const signOut = useSignOutWhenUnauthorized();
  useLiveQueries(connection, signOut);
  useLocalConnectionNotice();
  return (
    <>
      {connection &&
        desktopShell &&
        remotes.map((remote) => (
          <RemoteLive key={remote.remote.environmentId} remote={remote} />
        ))}
      {children}
    </>
  );
}
