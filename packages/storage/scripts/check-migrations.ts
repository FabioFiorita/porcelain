import { GitHubAccountRow } from '../src/db/models/github-accounts.ts';
import { fileURLToPath } from 'node:url';
import { Data, Effect, FileSystem, Schema, Stream, String } from 'effect';
import { ChildProcess } from 'effect/process';
import { SqlClient, SqlSchema } from 'effect/sql';
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { databaseLayer } from '../src/db/connection.ts';
import { DeviceRow } from '../src/db/models/devices.ts';
import { DraftCommentRow } from '../src/db/models/draft-comments.ts';
import { EnvironmentIconRow } from '../src/db/models/environment-icon.ts';
import { EnvironmentNameRow } from '../src/db/models/environment-name.ts';
import { EnvironmentRow } from '../src/db/models/environment.ts';
import { InventoryProjectRow } from '../src/db/models/inventory-projects.ts';
import { PairingGrantRow } from '../src/db/models/pairing-grants.ts';
import { FilePreferenceRow } from '../src/db/models/project-file-preferences.ts';
import { RemoteAccessRow } from '../src/db/models/remote-access.ts';
import { ReviewGitSettingsRow } from '../src/db/models/review-git-settings.ts';
import { ReviewedFileRow } from '../src/db/models/reviewed-files.ts';
import { WorktreePresenceRow } from '../src/db/models/worktree-presence.ts';
import { nativeMigrationHistoryProblems } from './native-migration-history.ts';

class MigrationCheckError extends Data.TaggedError('MigrationCheckError')<{
  message: string;
}> {}

const directory = fileURLToPath(new URL('../', import.meta.url));
const nativeRegistry = fileURLToPath(
  new URL('../src/db/migrate.ts', import.meta.url),
);
const models = [
  GitHubAccountRow,
  DeviceRow,
  DraftCommentRow,
  EnvironmentIconRow,
  EnvironmentNameRow,
  EnvironmentRow,
  InventoryProjectRow,
  PairingGrantRow,
  FilePreferenceRow,
  RemoteAccessRow,
  ReviewGitSettingsRow,
  ReviewedFileRow,
  WorktreePresenceRow,
];
const git = Effect.fn('StorageCheck.git')(function* (args: readonly string[]) {
  return yield* Effect.gen(function* () {
    const child = yield* ChildProcess.make('git', args, {
      cwd: directory,
      stderr: 'ignore',
    });
    const [stdout, code] = yield* Effect.all(
      [
        child.stdout.pipe(
          Stream.decodeText(),
          Stream.runFold(
            () => '',
            (text, chunk) => text + chunk,
          ),
        ),
        child.exitCode,
      ],
      { concurrency: 'unbounded' },
    );
    return code === 0 ? stdout : undefined;
  }).pipe(Effect.scoped);
});

const check = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const mergeBase = (yield* git(['merge-base', 'HEAD', 'origin/main']))?.trim();
  const base =
    mergeBase ??
    (yield* git(['rev-parse', '--verify', '--quiet', 'HEAD~1']))?.trim();
  const problems: string[] = [];
  if (!base)
    problems.push(
      'No shipped base: fetch the history so edited migrations can be detected.',
    );
  if (base) {
    const nativeHistory = yield* git([
      'show',
      `${base}:packages/storage/src/db/migrate.ts`,
    ]);
    if (nativeHistory === undefined)
      problems.push(`No shipped native migration registry found in ${base}.`);
    else
      problems.push(
        ...nativeMigrationHistoryProblems(
          nativeHistory,
          yield* fs.readFileString(nativeRegistry),
        ),
      );
  }
  const temporary = yield* fs.makeTempDirectoryScoped({
    prefix: 'porcelain-storage-check-',
  });
  const database = databaseLayer(temporary, {
    busyTimeoutMs: 5000,
  });
  const structure = Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const columns = SqlSchema.findAll({
      Request: Schema.String,
      Result: Schema.Struct({
        name: Schema.String,
        notnull: Schema.Int,
        pk: Schema.Int,
      }),
      execute: (table) => sql`PRAGMA table_info(${sql(table)})`,
    });
    for (const model of models) {
      const actual = yield* columns(model.tableName);
      const expected = Object.entries(model.fields);
      const names = new Set(expected.map(([key]) => String.camelToSnake(key)));
      for (const [key, field] of expected) {
        const column = actual.find(
          (column) => column.name === String.camelToSnake(key),
        );
        if (!column)
          problems.push(
            `Schema change without a migration: ${model.tableName}.${key} is absent.`,
          );
        else if (
          Schema.is(Schema.toEncoded(field))(null) !==
          (column.notnull === 0 && column.pk === 0)
        )
          problems.push(
            `Schema change without a migration: ${model.tableName}.${key} nullability differs.`,
          );
      }
      for (const column of actual)
        if (!names.has(column.name))
          problems.push(
            `Schema column without a model: ${model.tableName}.${column.name}.`,
          );
    }
    if ((yield* sql`PRAGMA foreign_key_check`).length !== 0)
      problems.push('Migrated database contains orphaned rows.');
  }).pipe(Effect.provide(database));
  yield* structure;
  if (problems.length > 0)
    return yield* Effect.fail(
      new MigrationCheckError({ message: problems.join('\n') }),
    );
  yield* Effect.logInfo(
    `Native SQL models and migrations agree; shipped native migrations match ${base}.`,
  );
}).pipe(Effect.scoped, Effect.provide(NodeServices.layer));

NodeRuntime.runMain(check);
