import { Effect, FileSystem, Path, Schema } from 'effect';
import type { DatabaseSync } from 'node:sqlite';
import { DatabaseCopyError } from '../errors/database-copy-error.ts';
import { reportsDamage } from './damaged-database.ts';

const COPIES_DIRECTORY = 'backups';
const COPY_NAME = /^inventory-\d{3}-to-\d{3}\.sqlite$/u;
const KEPT_COPIES = 3;
const countSchema = Schema.Struct({ count: Schema.Number });
const versionSchema = Schema.Struct({ version: Schema.NullOr(Schema.Number) });

const listCopies = Effect.fn('Storage.listCopies')(function* (
  dataDirectory: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = path.join(dataDirectory, COPIES_DIRECTORY);
  const names = yield* fs
    .readDirectory(directory)
    .pipe(
      Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeed([])),
    );
  return names
    .filter((name) => COPY_NAME.test(name))
    .sort()
    .reverse()
    .map((name) => path.join(directory, name));
});

export const newestCopy = Effect.fn('Storage.newestCopy')(function* (
  dataDirectory: string,
) {
  return (yield* listCopies(dataDirectory))[0];
});

function recordedVersion(database: DatabaseSync): number | undefined {
  const tables = Schema.decodeUnknownSync(countSchema)(
    database
      .prepare(
        "SELECT count(*) AS count FROM sqlite_master WHERE type = 'table'",
      )
      .get(),
  );
  if (tables.count === 0) return undefined;
  const ledger = Schema.decodeUnknownSync(countSchema)(
    database
      .prepare(
        "SELECT count(*) AS count FROM sqlite_master WHERE name = 'porcelain_migrations'",
      )
      .get(),
  );
  if (ledger.count === 0) return 0;
  return (
    Schema.decodeUnknownSync(versionSchema)(
      database
        .prepare(
          'SELECT max(migration_id) AS version FROM porcelain_migrations',
        )
        .get(),
    ).version ?? 0
  );
}

export const copyBeforeMigrating = Effect.fn('Storage.copyBeforeMigrating')(
  function* (database: DatabaseSync, dataDirectory: string, latest: number) {
    const from = yield* Effect.sync(() => recordedVersion(database));
    if (from === undefined || from >= latest) return;
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = path.join(dataDirectory, COPIES_DIRECTORY);
    const version = (id: number) => id.toString().padStart(3, '0');
    const copy = path.join(
      directory,
      `inventory-${version(from)}-to-${version(latest)}.sqlite`,
    );
    const partial = `${copy}.partial`;
    const sync = (file: string) =>
      fs.open(file).pipe(
        Effect.flatMap((opened) => opened.sync),
        Effect.scoped,
      );
    yield* Effect.gen(function* () {
      yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 });
      yield* fs.remove(partial, { force: true });
      yield* Effect.sync(() => {
        database.prepare('VACUUM INTO ?').run(partial);
      });
      yield* fs.chmod(partial, 0o600);
      yield* sync(partial);
      yield* fs.rename(partial, copy);
      yield* sync(directory);
      const old = (yield* listCopies(dataDirectory)).slice(KEPT_COPIES);
      yield* Effect.forEach(old, (file) => fs.remove(file), { discard: true });
    }).pipe(
      Effect.ensuring(fs.remove(partial, { force: true }).pipe(Effect.ignore)),
      Effect.orDie,
      Effect.catchDefect((error) =>
        Effect.die(
          reportsDamage(error)
            ? error
            : new DatabaseCopyError({
                path: copy,
                reason: error instanceof Error ? error.message : String(error),
              }),
        ),
      ),
    );
  },
);
