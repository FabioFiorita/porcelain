import { Effect, type FileSystem, type Path, type Scope } from 'effect';
import { isNonLoopbackHttpAddress } from '@porcelain/access/rules';
import type { ServerSettings } from '../config/server-settings.ts';
import type { Runtime } from '../ports/runtime.ts';
import type { ServerHost } from '../ports/server-host.ts';
import { LAN_WARNING_LINES } from './lan-disclosure.ts';

export type StartServer = (
  settings: ServerSettings,
  host: ServerHost,
) => Effect.Effect<
  Runtime,
  never,
  Scope.Scope | FileSystem.FileSystem | Path.Path
>;

type LauncherDependencies = {
  startServer: StartServer;
  host: ServerHost;
  output: (message: string) => void;
};

export const runLocalServer = Effect.fn('runLocalServer')(function* (
  settings: ServerSettings,
  dependencies: LauncherDependencies,
) {
  const server = yield* dependencies.startServer(settings, dependencies.host);
  return yield* Effect.gen(function* () {
    const startupLan = isNonLoopbackHttpAddress(server.address);
    const disclosedLan =
      startupLan || (yield* server.managedLan.initiallyListening);
    const discloseLan = () => {
      for (const line of LAN_WARNING_LINES) dependencies.output(line);
    };
    yield* Effect.sync(() => {
      dependencies.output(`Porcelain listening at ${server.address}`);
      if (disclosedLan) discloseLan();
      dependencies.output(`Owner socket: ${server.socketPath}`);
      dependencies.output(
        'Pair a device with: porcelain pair <name> --address <origin>',
      );
    });
    if (!disclosedLan) {
      yield* server.managedLan.listening;
      yield* Effect.sync(discloseLan);
    }
    return yield* Effect.never;
  }).pipe(Effect.ensuring(server.close()));
});
