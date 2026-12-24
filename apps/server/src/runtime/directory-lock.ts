import { Effect, Exit, FileSystem, Path, Schema } from 'effect';
import * as PlatformError from 'effect/PlatformError';
import { DatabaseSync } from 'node:sqlite';
import type { DirectoryLock } from '../ports/directory-lock.ts';
import {
  readJsonFile,
  syncPath,
  writeJsonFile,
} from '../installer/json-file.ts';

type DirectoryLockOptions = {
  path: string;
  waitMs: number;
  pollMs: number;
  held: () => Error;
};
const witnessSchema = Schema.Struct({ witness: Schema.String });
const SQLITE_BUSY = 5;

const tryLock = Effect.fn('DirectoryLock.tryLock')((file: string) =>
  Effect.try({
    try: () => {
      const database = new DatabaseSync(file);
      try {
        database.exec('BEGIN EXCLUSIVE');
        return database;
      } catch (error) {
        database.close();
        if (
          error instanceof Error &&
          'errcode' in error &&
          typeof error.errcode === 'number' &&
          (error.errcode & 0xff) === SQLITE_BUSY
        )
          return undefined;
        throw error;
      }
    },
    catch: (cause) =>
      PlatformError.systemError({
        _tag: 'Unknown',
        module: 'DirectoryLock',
        method: 'tryLock',
        pathOrDescriptor: file,
        cause,
      }),
  }),
);

export const directoryLockIsHeld = Effect.fn('directoryLockIsHeld')(function* (
  path: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const file = `${path}.sqlite`;
  if (!(yield* fs.exists(file))) return false;
  const database = yield* tryLock(file);
  yield* Effect.sync(() => database?.close());
  return database === undefined;
});

export const acquireDirectoryLock = Effect.fn('acquireDirectoryLock')(
  function* (options: DirectoryLockOptions) {
    const services = yield* Effect.context<FileSystem.FileSystem | Path.Path>();
    const fs = yield* FileSystem.FileSystem;
    const pathApi = yield* Path.Path;
    const directory = pathApi.dirname(options.path);
    const witnessFile = `${options.path}.witness`;
    yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 });
    const claim = Effect.gen(function* () {
      for (let waited = 0; ; waited += options.pollMs) {
        const database = yield* tryLock(`${options.path}.sqlite`);
        if (database !== undefined) return database;
        const outlastsStatusCheck = waited > 0;
        if (outlastsStatusCheck && waited >= options.waitMs)
          return yield* Effect.fail(options.held());
        yield* Effect.sleep(options.pollMs);
      }
    });
    const release = Effect.fn('DirectoryLock.release')(function* (
      database: DatabaseSync,
      keepWitness: boolean,
    ) {
      if (!database.isOpen) return;
      yield* Effect.gen(function* () {
        if (keepWitness || !(yield* fs.exists(witnessFile))) return;
        yield* fs.remove(witnessFile);
        yield* syncPath(directory);
      }).pipe(
        Effect.provide(services),
        Effect.orDie,
        Effect.ensuring(Effect.sync(() => database.close())),
      );
    }, Effect.uninterruptible);
    const database = yield* Effect.acquireRelease(
      claim,
      (database, exit) => release(database, Exit.isFailure(exit)),
      { interruptible: true },
    );
    const recorded = yield* readJsonFile(witnessFile, witnessSchema);
    return {
      release: release(database, false),
      witness: recorded.kind === 'value' ? recorded.value.witness : undefined,
      recordWitness: Effect.fn('DirectoryLock.recordWitness')((witness) =>
        writeJsonFile(witnessFile, { witness }, true).pipe(
          Effect.provide(services),
        ),
      ),
    } satisfies DirectoryLock;
  },
);
