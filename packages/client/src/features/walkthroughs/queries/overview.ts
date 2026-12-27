import { Option } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { clientWorktreeRead } from '../../../shared/api/worktree-read.ts';
import { readInventory } from '../../projects/queries/inventory.ts';
import { readProjectPullRequests } from '../../projects/queries/pull-requests.ts';
import { worktreePullRequest } from '../../projects/rules/pull-request.ts';

export const readWalkthroughOverview = Atom.family(
  (selection: WorktreeSelection) =>
    clientWorktreeRead(selection, ['walkthrough', 'overview'], (api) =>
      api.walkthroughOverview.readWalkthroughOverview({
        params: { worktreeId: selection.scope.worktreeId },
      }),
    ),
);

export const readWalkthroughPage = Atom.family(
  (selection: WorktreeSelection & { pageId: string }) =>
    clientWorktreeRead(
      selection,
      ['walkthrough-asset', 'page', selection.pageId],
      (api) =>
        api.walkthroughOverview.readWalkthroughPage({
          params: {
            worktreeId: selection.scope.worktreeId,
            pageId: selection.pageId,
          },
        }),
    ),
);

export type WorktreePull = {
  readonly number: number | undefined;
  readonly pending: boolean;
};

export const worktreePull = Atom.family(
  ({ connection, scope }: WorktreeSelection) =>
    Atom.readable((get): WorktreePull => {
      const inventory = get(readInventory(connection));
      const worktree = Option.getOrUndefined(AsyncResult.value(inventory))
        ?.projects.find(({ id }) => id === scope.projectId)
        ?.worktrees.find(({ id }) => id === scope.worktreeId);
      const listed = get(
        readProjectPullRequests({ connection, projectId: scope.projectId }),
      );
      const pulls = Option.getOrUndefined(AsyncResult.value(listed));
      const pull =
        worktree && pulls?.kind === 'available'
          ? worktreePullRequest(pulls.pullRequests, {
              branch: worktree.branch,
              main: worktree.main,
            })
          : undefined;
      return {
        number: pull?.number,
        pending:
          AsyncResult.isInitial(inventory) || AsyncResult.isInitial(listed),
      };
    }).pipe(Atom.setIdleTTL(0)),
);
