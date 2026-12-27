import { Effect } from 'effect';
import { Atom } from 'effect/reactivity';
import { useAtom } from '@effect/atom-react';
import {
  EnvironmentCommands,
  issuePairing,
  readPairedAccessOnce,
  revokeAccess,
  type EnvironmentConnection,
} from '@porcelain/client/access';
import { ConnectionError } from '@porcelain/client/transport';
import { clientRuntime } from '../../../shared/application/store';
import { REQUEST_TIMEOUT_MS } from '../../../config/limits';

const addWayIn = Atom.family((connection: EnvironmentConnection) =>
  clientRuntime
    .fn((address: string, get) =>
      Effect.gen(function* () {
        const commands = yield* EnvironmentCommands;
        const access = yield* get.result(readPairedAccessOnce(connection));
        const own = access?.devices.find((device) => device.current);
        const issued = own
          ? yield* get.setResult(issuePairing(connection), {
              label: own.label,
              addresses: [address],
              trusted: own.trusted,
              canManageSharing: own.canManageSharing === true,
            })
          : null;
        if (!issued)
          return yield* Effect.fail(
            new ConnectionError({
              message:
                'This computer did not make a link for this device. Use Add connection instead.',
            }),
          );
        yield* commands
          .pair({ value: issued.link, environmentId: connection.environmentId })
          .pipe(
            Effect.timeout(REQUEST_TIMEOUT_MS),
            Effect.tapError(() =>
              get
                .setResult(
                  revokeAccess({ connection, id: issued.id }),
                  undefined,
                )
                .pipe(Effect.ignore),
            ),
          );
      }),
    )
    .pipe(Atom.keepAlive),
);

export function useAddWayIn(connection: EnvironmentConnection) {
  const [result, add] = useAtom(addWayIn(connection));
  return { result, add };
}
