import { useAtom, useAtomSet, useAtomValue } from '@effect/atom-react';
import { Atom } from 'effect/reactivity';
import {
  readingAt,
  readingOfRun,
  type WalkthroughReading,
} from '@porcelain/client/walkthroughs/rules';

export const walkthroughAsking = Atom.family((_key: string) =>
  Atom.make(false).pipe(Atom.keepAlive),
);

const walkthroughReading = Atom.family((_run: string) =>
  Atom.make<WalkthroughReading | undefined>(undefined).pipe(Atom.keepAlive),
);

export function useWalkthroughReading(run: string, total: number) {
  const [saved, save] = useAtom(walkthroughReading(run));
  const reading = readingOfRun(saved, run, total);
  return {
    reading,
    goTo: (step: number) => save(readingAt(reading, step, total)),
    finish: () =>
      save({ ...reading, read: [...new Set([...reading.read, total])] }),
  };
}

const walkthroughReadingOffset = Atom.family((_key: string) =>
  Atom.make(0).pipe(Atom.keepAlive),
);

const walkthroughOpeningOffset = Atom.family((key: string) =>
  Atom.make((get) => get.once(walkthroughReadingOffset(key))).pipe(
    Atom.setIdleTTL(0),
  ),
);

export function useWalkthroughOffset(key: string) {
  return {
    initial: useAtomValue(walkthroughOpeningOffset(key)),
    remember: useAtomSet(walkthroughReadingOffset(key)),
  };
}
