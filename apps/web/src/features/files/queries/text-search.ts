import { useAtomRefresh, useAtomValue } from '@effect/atom-react';
import { searchWorktreeText } from '@porcelain/client/files';
import type { FilesScope } from '@porcelain/client/files/rules';
import type { Connection } from '@/shared/workspace/connection';

export function useTextSearch(
  connection: Connection,
  scope: FilesScope,
  text: string,
) {
  const found = searchWorktreeText({ connection, scope, text });
  return { result: useAtomValue(found), refresh: useAtomRefresh(found) };
}
