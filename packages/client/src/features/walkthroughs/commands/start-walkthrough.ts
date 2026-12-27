import {
  walkthroughStartRequest,
  walkthroughStartFailure,
  type WalkthroughFailure,
  type WalkthroughRun,
} from '../rules/walkthrough.ts';
import { pullRequestBase } from '../../projects/rules/pull-request.ts';
import { readProjectPullRequests } from '../../projects/queries/pull-requests.ts';
import { Effect, Option } from 'effect';
import { AsyncResult, Atom, Reactivity } from 'effect/reactivity';
import type { StartWalkthroughRequest } from '@porcelain/contracts/walkthroughs';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { requestApi } from '../../../shared/api/client.ts';
import { startedWalkthroughs } from '../store/started.ts';
import { queryKeys } from '../../../shared/api/query-keys.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import {
  commandView,
  settledFailure,
} from '../../../shared/api/command-view.ts';

const startWalkthrough = Atom.family((selection: WorktreeSelection) =>
  clientRuntime(selection.connection).fn(
    Effect.fn('Walkthroughs.start')(function* (
      payload: StartWalkthroughRequest,
      get: Atom.FnContext,
    ) {
      const run = yield* requestApi(selection.connection, (api) =>
        api.walkthroughs.startWalkthrough({
          params: { worktreeId: selection.scope.worktreeId },
          payload,
        }),
      );
      if (run.state.status === 'queued' || run.state.status === 'running')
        get.set(startedWalkthroughs, [
          ...get.registry
            .get(startedWalkthroughs)
            .filter((started) => started.runId !== run.id),
          { ...selection, runId: run.id, branch: run.branch },
        ]);
      yield* Reactivity.invalidate([
        queryKeys.reviewSurface(
          selection.connection.environmentId,
          selection.scope,
          ['walkthrough'],
        ),
      ]);
      return run;
    }),
  ),
);

type StartTarget = WorktreeSelection & { readonly branch: string | undefined };

export type WalkthroughStart = {
  readonly accepted: WalkthroughRun | undefined;
  readonly pending: boolean;
  readonly failure: WalkthroughFailure | undefined;
};

const selectionOf = ({ connection, scope }: WorktreeSelection) => ({
  connection,
  scope: { projectId: scope.projectId, worktreeId: scope.worktreeId },
});

const pullsOf = ({ connection, scope }: WorktreeSelection) =>
  readProjectPullRequests({ connection, projectId: scope.projectId });

export const walkthroughStart = Atom.family((target: StartTarget) =>
  commandView(
    startWalkthrough(selectionOf(target)),
    (result, get): WalkthroughStart => {
      get(pullsOf(target));
      const accepted = Option.getOrUndefined(AsyncResult.value(result));
      return {
        accepted: accepted?.branch === target.branch ? accepted : undefined,
        pending: result.waiting,
        failure: settledFailure(result, walkthroughStartFailure),
      };
    },
  ),
);

export const requestWalkthrough = Atom.family((target: StartTarget) =>
  Atom.fn(
    (
      input: {
        readonly displayedRun:
          | Pick<WalkthroughRun, 'pullRequestNumber'>
          | undefined;
        readonly base?: string | undefined;
        readonly writer?: StartWalkthroughRequest['writer'] | undefined;
      },
      get,
    ) => {
      const pulls = Option.getOrUndefined(
        AsyncResult.value(get.registry.get(pullsOf(target))),
      );
      const pullRequests =
        pulls?.kind === 'available' ? pulls.pullRequests : undefined;
      return get.setResult(
        startWalkthrough(selectionOf(target)),
        walkthroughStartRequest({
          ...input,
          branch: target.branch,
          pullRequests,
          base: input.base ?? pullRequestBase(pullRequests, target.branch),
        }),
      );
    },
  ),
);
