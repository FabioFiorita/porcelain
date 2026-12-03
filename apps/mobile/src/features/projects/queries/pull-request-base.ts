import { useAtomValue } from '@effect/atom-react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { readProjectPullRequests } from '@porcelain/client/projects';
import { pullRequestBase } from '@porcelain/client/projects/rules';
import type { RuntimeConnection } from '@porcelain/client/transport';
import type { Workspace } from '../commands/workspace-connection';

export function usePullRequestBase(
  workspace: Pick<Workspace, 'scope' | 'worktree'> & {
    connection: RuntimeConnection;
  },
) {
  const pulls = Option.getOrUndefined(
    AsyncResult.value(
      useAtomValue(
        readProjectPullRequests({
          connection: workspace.connection,
          projectId: workspace.scope.projectId,
        }),
      ),
    ),
  );
  return pullRequestBase(
    pulls?.kind === 'available' ? pulls.pullRequests : undefined,
    workspace.worktree.branch ?? undefined,
  );
}
