import { Atom } from 'effect/reactivity';
import { PULL_WAIT_MS } from '@/config/limits';

export const agentPageHeight = Atom.family((_pageId: string) =>
  Atom.make<number | undefined>(undefined).pipe(Atom.keepAlive),
);

export const pullWaitOver = Atom.family((_worktreeId: string) =>
  Atom.make((get) => {
    const timer = setTimeout(() => get.setSelf(true), PULL_WAIT_MS);
    get.addFinalizer(() => clearTimeout(timer));
    return false;
  }).pipe(Atom.setIdleTTL(0)),
);
