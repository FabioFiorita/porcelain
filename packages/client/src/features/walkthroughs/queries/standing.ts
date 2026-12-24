import { Option } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { readInventory } from '../../projects/queries/inventory.ts';
import type { StartedWalkthrough } from '../store/started.ts';

export const walkthroughStanding = Atom.family(
  ({ connection, scope }: WorktreeSelection) =>
    Atom.readable(
      (get) =>
        Option.getOrUndefined(AsyncResult.value(get(readInventory(connection))))
          ?.projects.flatMap((project) => project.worktrees)
          .find((worktree) => worktree.id === scope.worktreeId)?.walkthrough,
    ).pipe(Atom.setIdleTTL(0)),
);

export const finishedWalkthrough = Atom.family((started: StartedWalkthrough) =>
  Atom.readable((get) => {
    const standing = get(
      walkthroughStanding({
        connection: started.connection,
        scope: started.scope,
      }),
    );
    return standing?.runId === started.runId && standing.state !== 'writing'
      ? standing.state
      : undefined;
  }).pipe(Atom.setIdleTTL(0)),
);
