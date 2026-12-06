import { useAtomSet, useAtomValue } from '@effect/atom-react';
import {
  useConfirmedRead,
  usePendingRead,
} from '@/shared/query/confirmed-read';
import {
  directoryListing,
  readDirectory,
  refreshDirectories,
} from '@porcelain/client/files';
import type { FilesScope } from '@porcelain/client/files/rules';
import { type Connection } from '@/shared/workspace/connection';

export function useDirectory(
  connection: Connection,
  scope: FilesScope,
  path: string,
) {
  return useConfirmedRead(readDirectory({ connection, scope, path })).value;
}

export function useDirectoryIfReady(
  connection: Connection,
  scope: FilesScope,
  path: string,
) {
  return usePendingRead(readDirectory({ connection, scope, path })).value;
}

export function useDirectories(
  connection: Connection,
  scope: FilesScope,
  paths: readonly string[],
) {
  const selection = { connection, scope, paths };
  const retry = useAtomSet(refreshDirectories(selection));
  return {
    ...useAtomValue(directoryListing(selection)),
    retry: () => retry(undefined),
  };
}
