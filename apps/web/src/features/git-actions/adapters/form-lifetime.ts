import { weakFamily } from '@/shared/lib/weak-family';
import { useAtomMount } from '@effect/atom-react';
import { Atom } from 'effect/reactivity';

const draftLifetime = weakFamily((controllers: Set<AbortController>) =>
  Atom.make((get) => {
    get.addFinalizer(() => {
      for (const controller of controllers) controller.abort();
      controllers.clear();
    });
  }),
);

export function useDraftCancellation(controllers: Set<AbortController>) {
  useAtomMount(draftLifetime(controllers));
}
