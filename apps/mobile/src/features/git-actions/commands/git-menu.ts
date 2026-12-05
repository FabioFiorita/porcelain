import { useAtomSet, useAtomValue } from '@effect/atom-react';
import {
  checkNetworkMenuOutcome,
  networkMenu,
  refreshNetworkMenuStatus,
  retryNetworkMenuAction,
  runNetworkMenuAction,
} from '@porcelain/client/git-actions';
import type { NetworkAction } from '@porcelain/client/git-actions/rules';
import type { Workspace } from '../../projects';
import { useWriteAllowed } from '../../access';

export function useGitMenu(selection: Pick<Workspace, 'connection' | 'scope'>) {
  const key = { connection: selection.connection, scope: selection.scope };
  const allowed = useWriteAllowed(key.connection.environmentId);
  const run = useAtomSet(runNetworkMenuAction(key));
  const retry = useAtomSet(retryNetworkMenuAction(key));
  const checkOutcome = useAtomSet(checkNetworkMenuOutcome(key));
  const refreshStatus = useAtomSet(refreshNetworkMenuStatus(key));
  return {
    ...useAtomValue(networkMenu(key)),
    run: (action: NetworkAction) => {
      if (allowed()) run(action);
    },
    retry: () => {
      if (allowed()) retry();
    },
    checkOutcome: () => checkOutcome(),
    refreshStatus: () => refreshStatus(),
  };
}
