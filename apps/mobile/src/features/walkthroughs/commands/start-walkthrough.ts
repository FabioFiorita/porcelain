import { useAtomSet, useAtomValue } from '@effect/atom-react';
import {
  requestWalkthrough,
  walkthroughStart,
} from '@porcelain/client/walkthroughs';
import type { WalkthroughRun } from '@porcelain/client/walkthroughs/rules';
import type { StartWalkthroughRequest } from '@porcelain/contracts/walkthroughs';
import type { Workspace } from '../../projects/index';
import { walkthroughSelection } from '../queries/walkthrough';
import { useWriteAllowed } from '../../access';

export function useStartWalkthrough(
  workspace: Workspace,
  displayedRun: WalkthroughRun | undefined,
  writer: StartWalkthroughRequest['writer'] | undefined,
) {
  const target = {
    ...walkthroughSelection(workspace),
    branch: workspace.worktree.branch ?? undefined,
  };
  const start = useAtomSet(requestWalkthrough(target));
  const allowed = useWriteAllowed(workspace.connection.environmentId);
  return {
    ...useAtomValue(walkthroughStart(target)),
    start: () => {
      if (allowed()) start({ displayedRun, writer });
    },
  };
}
