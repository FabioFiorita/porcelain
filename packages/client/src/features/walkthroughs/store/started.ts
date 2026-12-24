import { Atom } from 'effect/reactivity';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';

export type StartedWalkthrough = WorktreeSelection & {
  readonly runId: string;
  readonly branch: string | undefined;
};

export const startedWalkthroughs = Atom.make<readonly StartedWalkthrough[]>(
  [],
).pipe(Atom.keepAlive);

export const walkthroughInView = Atom.make((): { key: string | undefined } => ({
  key: undefined,
})).pipe(Atom.keepAlive);

export const walkthroughViewKey = ({ connection, scope }: WorktreeSelection) =>
  `${connection.environmentId}/${scope.worktreeId}`;
