import { Atom } from 'effect/reactivity';
import type { KeptReview } from '../rules/comments.ts';

type Key = { readonly environmentId: string; readonly worktreeId: string };

export const keptReview = Atom.family((_key: Key) =>
  Atom.make<KeptReview | undefined>(undefined).pipe(Atom.keepAlive),
);

export const unconfirmedReview = Atom.family((_key: Key) =>
  Atom.make<readonly string[]>([]).pipe(Atom.keepAlive),
);
