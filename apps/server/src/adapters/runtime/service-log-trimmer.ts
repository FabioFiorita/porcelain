import { Effect, FileSystem, Option, Path } from 'effect';
import type { PlatformError } from 'effect/PlatformError';
import type { JobRunner } from '../../ports/job-runner.ts';

const NEWLINE = 0x0a;

export const openServiceLogTrimmer = Effect.fn('openServiceLogTrimmer')(
  function* (directory: string | undefined, limitBytes: number) {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const readTail = Effect.fn('ServiceLogTrimmer.readTail')(function* (
      file: string,
      size: number,
    ) {
      const handle = yield* fs.open(file, { flag: 'r' });
      const tail = Option.getOrElse(
        yield* handle.readAlloc(limitBytes, {
          position: BigInt(size - limitBytes),
        }),
        () => new Uint8Array(),
      );
      const lineStart = tail.indexOf(NEWLINE) + 1;
      return lineStart > 0 && lineStart < tail.length
        ? tail.subarray(lineStart)
        : tail;
    }, Effect.scoped);

    const trim = Effect.fn('ServiceLogTrimmer.trim')(function* (file: string) {
      const info = yield* fs.stat(file);
      const size = Number(info.size);
      if (info.type !== 'File' || size <= limitBytes) return;
      const backup = `${file}.1`;
      yield* fs.writeFile(backup, yield* readTail(file, size), { mode: 0o600 });
      yield* fs.chmod(backup, 0o600);
      yield* fs.truncate(file, 0);
    });

    return {
      execute: Effect.fn('ServiceLogTrimmer.execute')(function* () {
        if (directory === undefined) return;
        const names = yield* fs.readDirectory(directory);
        for (const name of names.filter((entry) => entry.endsWith('.log')))
          yield* trim(path.join(directory, name));
      }),
    } satisfies JobRunner<PlatformError>;
  },
);
