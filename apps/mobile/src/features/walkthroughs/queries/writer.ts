import { useAtom, useAtomSet } from '@effect/atom-react';
import {
  recheckWalkthroughWriterSettings,
  walkthroughWriter,
} from '@porcelain/client/projects';
import type { Workspace } from '../../projects/index';

export function useWalkthroughWriter({
  connection,
  scope,
}: Pick<Workspace, 'connection' | 'scope'>) {
  const [writer, choose] = useAtom(walkthroughWriter({ connection, scope }));
  const recheck = useAtomSet(recheckWalkthroughWriterSettings(connection));
  return { ...writer, choose, refresh: () => recheck(undefined) };
}

export type WalkthroughWriter = ReturnType<typeof useWalkthroughWriter>;
