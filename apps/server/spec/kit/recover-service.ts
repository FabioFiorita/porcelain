import { NodeServices } from '@effect/platform-node';
import { Clock, Effect } from 'effect';
import { LIMITS } from '../../src/config/limits.ts';
import { Installer, InstallerOptions } from '../../src/installer/installer.ts';

const [homeDirectory, packageRoot] = process.argv.slice(2);
if (!homeDirectory || !packageRoot) throw new Error('Missing service fixture');

await Effect.runPromise(
  Effect.gen(function* () {
    const installer = yield* Installer;
    return yield* installer.execute({ action: 'recover' });
  }).pipe(
    Effect.provide(Installer.layer),
    Effect.provideServiceEffect(
      InstallerOptions,
      Effect.gen(function* () {
        return {
          homeDirectory,
          packageRoot,
          packageVersion: '2.0.0',
          uid: 501,
          searchPath: '',
          runner: () => Effect.succeed({ code: 1, stdout: '', stderr: '' }),
          ownerProbe: { probe: () => Effect.succeed({ kind: 'absent' }) },
          clock: yield* Clock.Clock,
          limits: LIMITS,
        };
      }),
    ),
    Effect.provide(NodeServices.layer),
  ),
);
