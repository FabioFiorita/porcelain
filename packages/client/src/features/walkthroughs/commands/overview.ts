import { Effect } from 'effect';
import { Atom, Reactivity } from 'effect/reactivity';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { requestApi, type PorcelainApi } from '../../../shared/api/client.ts';
import { queryKeys } from '../../../shared/api/query-keys.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';

const overviewCommand = <A, E>(
  { connection, scope }: WorktreeSelection,
  request: (api: PorcelainApi, worktreeId: string) => Effect.Effect<A, E>,
) =>
  clientRuntime(connection).fn(
    Effect.fn('Walkthroughs.changeOverview')(function* () {
      yield* requestApi(connection, (api) => request(api, scope.worktreeId));
      yield* Reactivity.invalidate([
        queryKeys.reviewSurface(connection.environmentId, scope, [
          'walkthrough',
        ]),
      ]);
    }),
  );

export const removeWalkthroughOverview = Atom.family(
  ({ part, ...selection }: WorktreeSelection & { part: 'page' | 'claims' }) =>
    overviewCommand(selection, (api, worktreeId) =>
      api.walkthroughOverview.removeWalkthroughOverview({
        params: { worktreeId },
        query: { part },
      }),
    ),
);

export const checkWalkthroughClaims = Atom.family(
  (selection: WorktreeSelection) =>
    overviewCommand(selection, (api, worktreeId) =>
      api.walkthroughOverview.checkWalkthroughClaims({
        params: { worktreeId },
      }),
    ),
);
