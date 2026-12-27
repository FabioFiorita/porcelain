import { Atom } from 'effect/reactivity';

type ReadyWalkthrough = {
  runId: string;
  environmentId: string;
  projectId: string;
  worktreeId: string;
};

export const readyWalkthrough = Atom.make<ReadyWalkthrough | undefined>(
  undefined,
).pipe(Atom.keepAlive);
