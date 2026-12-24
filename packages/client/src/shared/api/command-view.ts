import { Cause } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';
import { ConnectionError } from './connection-error.ts';

type Command = Atom.Writable<
  AsyncResult.AsyncResult<unknown, unknown>,
  typeof Atom.Reset
>;

export const commandLifetime = Atom.family((command: Command) =>
  Atom.make((get) => {
    get.mount(command);
    const registry = get.registry;
    get.addFinalizer(() => {
      if (!registry.getNodes().has(command)) return;
      if (!registry.get(command).waiting)
        return registry.set(command, Atom.Reset);
      const release = registry.mount(command);
      const settled = registry.subscribe(command, (result) => {
        if (result.waiting) return;
        settled();
        release();
      });
    });
  }),
);

export function commandView<I, A, E, View>(
  command: Atom.AtomResultFn<I, A, E>,
  view: (result: AsyncResult.AsyncResult<A, E>, get: Atom.AtomContext) => View,
): Atom.Atom<View> {
  return Atom.readable((get) => {
    get(commandLifetime(command));
    return view(get(command), get);
  });
}

export function settledFailure<A>(
  result: AsyncResult.AsyncResult<unknown, unknown>,
  describe: (error: unknown) => A,
): A | undefined {
  if (!AsyncResult.isFailure(result) || result.waiting) return undefined;
  return describe(
    Cause.hasInterruptsOnly(result.cause)
      ? new ConnectionError({
          message: 'Porcelain did not answer in time. Try again.',
        })
      : Cause.squash(result.cause),
  );
}
