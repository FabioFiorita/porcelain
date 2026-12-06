import { useAtom, useAtomSet } from '@effect/atom-react';
import {
  recheckWalkthroughWriterSettings,
  walkthroughWriter,
} from '@porcelain/client/projects';
import type { DocumentProps } from '@/features/workspace/index';

export function useWalkthroughWriter(document: DocumentProps) {
  const { connection } = document.context;
  const { projectId, worktreeId } = document.scope;
  const scope = { projectId, worktreeId };
  const [writer, choose] = useAtom(walkthroughWriter({ connection, scope }));
  const recheck = useAtomSet(recheckWalkthroughWriterSettings(connection));
  return { ...writer, choose, refresh: () => recheck(undefined) };
}
