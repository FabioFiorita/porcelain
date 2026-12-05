import { useAtomValue } from '@effect/atom-react';
import { pullRequestBaseOf } from '@porcelain/client/projects';
import type { RuntimeConnection } from '@porcelain/client/transport';
import type { Workspace } from '../../projects/index';

export function usePullRequestBase(
  workspace: Pick<Workspace, 'scope' | 'worktree'> & {
    connection: RuntimeConnection;
  },
) {
  return useAtomValue(
    pullRequestBaseOf({
      connection: workspace.connection,
      projectId: workspace.scope.projectId,
      branch: workspace.worktree.branch ?? undefined,
    }),
  );
}
