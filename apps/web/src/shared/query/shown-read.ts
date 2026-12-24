import { useAtomValue } from '@effect/atom-react';
import { Effect } from 'effect';
import { Atom } from 'effect/reactivity';
import { READ_UNSHOWN_MS } from '@/config/limits';

const holdUntilShown = Atom.family((read: Atom.Atom<unknown>) => {
  const hold = Atom.make((get) =>
    Effect.acquireUseRelease(
      Effect.sync(() => get.registry.mount(read)),
      () => Effect.sleep(READ_UNSHOWN_MS),
      (release) => Effect.sync(release),
    ),
  );
  return Atom.readable((get) => {
    get.mount(hold);
    return null;
  }).pipe(Atom.setIdleTTL(READ_UNSHOWN_MS));
});

export function useShownRead<A>(read: Atom.Atom<A>) {
  const value = useAtomValue(read);
  useAtomValue(holdUntilShown(read));
  return value;
}
