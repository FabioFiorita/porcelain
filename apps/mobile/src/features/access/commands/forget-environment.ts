import { Effect } from 'effect';
import { Atom } from 'effect/reactivity';
import { useAtom } from '@effect/atom-react';
import { EnvironmentCommands } from '@porcelain/client/access';
import {
  ACCESS_LEFT_BEHIND,
  type Remote,
} from '@porcelain/client/access/rules';
import { Alert } from 'react-native';
import { clientRuntime } from '../../../shared/application/store';

const forgetEnvironment = Atom.family((environmentId: string) =>
  clientRuntime
    .fn((_: void) =>
      Effect.gen(function* () {
        const commands = yield* EnvironmentCommands;
        const { accessEnded } = yield* commands.forget(environmentId);
        if (accessEnded) return;
        Alert.alert(ACCESS_LEFT_BEHIND.title, ACCESS_LEFT_BEHIND.message);
      }),
    )
    .pipe(Atom.keepAlive),
);

export function useForgetEnvironment(remote: Pick<Remote, 'environmentId'>) {
  const [result, run] = useAtom(forgetEnvironment(remote.environmentId));
  return { result, forget: () => run(undefined) };
}
