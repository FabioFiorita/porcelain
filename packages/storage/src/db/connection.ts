import { Effect, FileSystem, Layer, Path, String } from 'effect';
import { SqlClient } from 'effect/sql';
import { SqliteClient, SqliteMigrator } from '@effect/sql-sqlite-node';
import { DamagedDatabaseError } from '../errors/damaged-database-error.ts';
import { InvalidDataDirectoryError } from '../errors/invalid-data-directory-error.ts';
import { newestCopy } from './copy-before-migrating.ts';
import { reportsDamage } from './damaged-database.ts';
import { DATABASE_FILE } from './database-files.ts';
import { createEnvironmentIdentity } from './environment-identity.ts';
import { nativeMigrations, upgradeLegacyDatabase } from './migrate.ts';

export function databaseLayer(
  dataDirectory: string,
  options: { worktreeIdLength: number; busyTimeoutMs: number },
) {
  const dieNamingDamage = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.orDie,
      Effect.catchDefect((error) =>
        Effect.gen(function* () {
          if (!reportsDamage(error)) return yield* Effect.die(error);
          const path = yield* Path.Path;
          return yield* Effect.die(
            new DamagedDatabaseError({
              path: path.join(dataDirectory, DATABASE_FILE),
              copy: yield* newestCopy(dataDirectory).pipe(Effect.orDie),
            }),
          );
        }),
      ),
    );
  const client = Layer.unwrap(
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      if (!path.isAbsolute(dataDirectory))
        return yield* Effect.die(new InvalidDataDirectoryError());
      yield* fs.makeDirectory(dataDirectory, { recursive: true, mode: 0o700 });
      const filename = path.join(dataDirectory, DATABASE_FILE);
      yield* upgradeLegacyDatabase(filename, options);
      return SqliteClient.layer({
        filename,
        busyTimeout: options.busyTimeoutMs,
        transformResultNames: String.snakeToCamel,
        transformQueryNames: String.camelToSnake,
      });
    }).pipe(dieNamingDamage),
  ).pipe(Layer.orDie);
  const migration = Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`PRAGMA foreign_keys = ON`;
    yield* SqliteMigrator.run({
      table: 'porcelain_migrations',
      loader: nativeMigrations,
    });
    yield* createEnvironmentIdentity();
  }).pipe(dieNamingDamage);
  return Layer.effectDiscard(migration).pipe(Layer.provideMerge(client));
}
