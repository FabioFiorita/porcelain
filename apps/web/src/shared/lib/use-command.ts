import { useAtom, useAtomMount } from '@effect/atom-react';
import type { Atom } from 'effect/reactivity';
import { commandLifetime } from '@porcelain/client/transport';

export function useCommand<Input, A, E>(
  command: Atom.AtomResultFn<Input, A, E>,
) {
  const operation = useAtom(command, { mode: 'promise' });
  useAtomMount(commandLifetime(command));
  return operation;
}
