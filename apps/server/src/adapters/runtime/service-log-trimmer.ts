import { Effect, FileSystem, Path } from 'effect';
import type { PlatformError } from 'effect/PlatformError';
import type { JobRunner } from '../../ports/job-runner.ts';
import { trimCappedLog } from './capped-log.ts';

export const openServiceLogTrimmer = Effect.fn('openServiceLogTrimmer')(
  function* (directory: string | undefined, limitBytes: number) {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const context = yield* Effect.context<FileSystem.FileSystem>();
    return {
      execute: Effect.fn('ServiceLogTrimmer.execute')(function* () {
        if (directory === undefined) return;
        const names = yield* fs.readDirectory(directory);
        for (const name of names.filter((entry) => entry.endsWith('.log')))
          yield* trimCappedLog(path.join(directory, name), limitBytes).pipe(
            Effect.provideContext(context),
          );
      }),
    } satisfies JobRunner<PlatformError>;
  },
);
