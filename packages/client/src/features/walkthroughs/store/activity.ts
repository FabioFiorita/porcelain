import { Atom } from 'effect/reactivity';
import type { WalkthroughActivity } from '../rules/progress.ts';

export const walkthroughActivity = Atom.family(
  (_key: {
    environmentId: string;
    worktreeId: string;
    change: 'run' | 'conversations';
  }) =>
    Atom.make<WalkthroughActivity | undefined>(undefined).pipe(Atom.keepAlive),
);
