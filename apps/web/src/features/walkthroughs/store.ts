import { useAtom } from '@effect/atom-react';
import { Atom } from 'effect/reactivity';

const walkthroughScreen = Atom.family((_run: string) =>
  Atom.make(0).pipe(Atom.keepAlive),
);

export const useWalkthroughScreen = (run: string) =>
  useAtom(walkthroughScreen(run));
