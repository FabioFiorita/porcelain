import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { Effect, FileSystem, Path, Schema } from 'effect';
import { Migrator, SqlClient } from 'effect/sql';
import { UnsupportedDatabaseVersionError } from '../errors/unsupported-database-version-error.ts';
import { copyBeforeMigrating } from './copy-before-migrating.ts';
import { reportsDamage } from './damaged-database.ts';
import { worktreeIdV1 } from './worktree-id-v1.ts';

const journalSchema = Schema.fromJsonString(
  Schema.Struct({
    entries: Schema.Array(
      Schema.Struct({
        idx: Schema.Int,
        when: Schema.Number,
        tag: Schema.String,
      }),
    ),
  }),
);
const hashRowsSchema = Schema.Array(Schema.Struct({ hash: Schema.String }));
const tableRowsSchema = Schema.Array(Schema.Struct({ name: Schema.String }));
const versionRowsSchema = Schema.Array(
  Schema.Struct({ user_version: Schema.Int }),
);

const nativeColumnSchema = Schema.Array(
  Schema.Struct({
    name: Schema.String,
    notnull: Schema.Int,
    dflt_value: Schema.NullOr(Schema.String),
  }),
);

const nativeHistorySchema = Schema.Array(
  Schema.Struct({ migration_id: Schema.Int, name: Schema.String }),
);

export const nativeMigrations = Migrator.fromRecord({
  '023_drop_git_action_history': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`DROP TABLE IF EXISTS porcelain_git_action_execution_v1`;
    yield* sql`DROP TABLE git_action_receipts`;
    yield* sql`DROP TABLE IF EXISTS cluster_replies`;
    yield* sql`DROP TABLE IF EXISTS cluster_messages`;
    yield* sql`DROP TABLE IF EXISTS cluster_locks`;
    yield* sql`DROP TABLE IF EXISTS cluster_runners`;
    yield* sql`DROP TABLE IF EXISTS cluster_migrations`;
  }),
  '022_writer_profiles': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE writer_profiles (
      id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      provider TEXT NOT NULL, home TEXT NOT NULL, executable TEXT NOT NULL
    )`;
  }),
  '021_walkthrough_decisions': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE walkthrough_decisions (
      run_id TEXT NOT NULL REFERENCES walkthrough_runs(id) ON DELETE CASCADE,
      worktree_id TEXT NOT NULL,
      step INTEGER NOT NULL,
      call INTEGER NOT NULL,
      option TEXT,
      decided_by TEXT NOT NULL CHECK(json_valid(decided_by)),
      decided_at TEXT NOT NULL,
      PRIMARY KEY (run_id, step, call)
    )`;
  }),
  '020_draft_comments': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE draft_comments (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      worktree_id TEXT NOT NULL REFERENCES worktree_presence(worktree_id) ON DELETE CASCADE,
      branch TEXT NOT NULL,
      head_oid TEXT NOT NULL,
      anchor TEXT NOT NULL CHECK(json_valid(anchor)),
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      published_url TEXT,
      published_at TEXT
    )`;
    yield* sql`CREATE INDEX draft_comments_worktree ON draft_comments(worktree_id, branch, sequence)`;
  }),
  '019_walkthrough_blocks': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`DELETE FROM walkthrough_runs WHERE status = 'ready' AND json_extract(payload, '$.run.state.content.version') IS NULL`;
  }),
  '018_drop_push_registrations': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`DROP TABLE push_registrations`;
  }),
  '017_preserve_reconnected_worktrees': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`ALTER TABLE worktree_presence ADD COLUMN preserved INTEGER NOT NULL DEFAULT 0 CHECK(preserved IN (0, 1))`;
  }),
  '016_remove_saved_reviews_and_comments': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE retained_reviewed_files (
      worktree_id TEXT NOT NULL REFERENCES worktree_presence(worktree_id) ON DELETE CASCADE,
      scope TEXT NOT NULL,
      branch TEXT NOT NULL,
      path TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      reviewed_at TEXT NOT NULL,
      stale INTEGER NOT NULL,
      UNIQUE(worktree_id, scope, branch, path)
    )`;
    yield* sql`INSERT INTO retained_reviewed_files SELECT worktree_id, scope, branch, path, fingerprint, reviewed_at, stale FROM reviewed_files WHERE worktree_id IS NOT NULL`;
    yield* sql`DROP TABLE reviewed_files`;
    yield* sql`ALTER TABLE retained_reviewed_files RENAME TO reviewed_files`;
    yield* sql`DROP TABLE comment_messages`;
    yield* sql`DROP TABLE comment_threads`;
    yield* sql`DROP TABLE comment_reads`;
    yield* sql`DROP TABLE comment_revision`;
    yield* sql`DROP TABLE review_agent_feedback`;
    yield* sql`DROP TABLE reviewed_layers`;
    yield* sql`DROP TABLE review_proof_files`;
    yield* sql`DROP TABLE review_seen`;
    yield* sql`DROP TABLE review_revisions`;
    yield* sql`DROP TABLE reviews`;
  }),
  '015_working_tree_walkthroughs': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE walkthrough_automatic_content (pr_key TEXT PRIMARY KEY, run_id TEXT REFERENCES walkthrough_runs(id) ON DELETE SET NULL)`;
    yield* sql`INSERT INTO walkthrough_automatic_content SELECT pr_key, run_id FROM walkthrough_automatic`;
    yield* sql`DROP TABLE walkthrough_automatic`;
    yield* sql`ALTER TABLE walkthrough_automatic_content RENAME TO walkthrough_automatic`;
    yield* sql`DELETE FROM walkthrough_runs`;
  }),
  '014_retire_review_push_kinds': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`UPDATE push_registrations SET kinds = '[]'`;
  }),
  '012_walkthrough_messages': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE walkthrough_messages (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      run_id TEXT NOT NULL REFERENCES walkthrough_runs(id) ON DELETE CASCADE,
      worktree_id TEXT NOT NULL,
      stop_title TEXT,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      post_status TEXT NOT NULL DEFAULT 'none' CHECK(post_status IN ('none', 'saved', 'posted')),
      post_url TEXT,
      posted_at TEXT,
      answer_status TEXT NOT NULL DEFAULT 'answering' CHECK(answer_status IN ('answering', 'answered', 'failed')),
      answer TEXT NOT NULL CHECK(json_valid(answer))
    )`;
    yield* sql`CREATE INDEX walkthrough_messages_worktree ON walkthrough_messages(worktree_id, sequence)`;
    yield* sql`CREATE INDEX walkthrough_messages_answering ON walkthrough_messages(sequence) WHERE answer_status = 'answering'`;
  }),
  '013_automatic_walkthroughs': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`ALTER TABLE walkthrough_messages ADD COLUMN writer TEXT CHECK(writer IS NULL OR json_valid(writer))`;
    yield* sql`UPDATE walkthrough_runs SET payload = json_set(payload, '$.run.writer.effort', 'high') WHERE json_extract(payload, '$.run.writer.effort') IS NULL`;
    yield* sql`CREATE TABLE walkthrough_default_writer (singleton INTEGER PRIMARY KEY CHECK(singleton = 1), payload TEXT NOT NULL CHECK(json_valid(payload)))`;
    yield* sql`DROP INDEX walkthrough_runs_current_head`;
    yield* sql`CREATE TABLE walkthrough_settings (project_id TEXT PRIMARY KEY REFERENCES inventory_projects(id) ON DELETE CASCADE, payload TEXT NOT NULL CHECK(json_valid(payload)))`;
    yield* sql`CREATE TABLE walkthrough_automatic (pr_key TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES walkthrough_runs(id))`;
    yield* sql`CREATE TABLE walkthrough_pull_titles (project_id TEXT NOT NULL REFERENCES inventory_projects(id) ON DELETE CASCADE, branch TEXT NOT NULL, title TEXT NOT NULL, PRIMARY KEY(project_id, branch))`;
  }),
  '011_walkthroughs': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE walkthrough_runs (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      worktree_id TEXT NOT NULL,
      head_oid TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('queued', 'running', 'ready', 'failed')),
      payload TEXT NOT NULL CHECK(json_valid(payload))
    )`;
    yield* sql`CREATE UNIQUE INDEX walkthrough_runs_current_head ON walkthrough_runs(worktree_id, head_oid) WHERE status != 'failed'`;
    yield* sql`CREATE TABLE walkthrough_evidence (
      run_id TEXT NOT NULL REFERENCES walkthrough_runs(id) ON DELETE CASCADE,
      asset_id TEXT NOT NULL,
      media_type TEXT NOT NULL,
      caption TEXT NOT NULL,
      bytes BLOB NOT NULL,
      PRIMARY KEY(run_id, asset_id)
    )`;
  }),
  '010_review_timing': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`ALTER TABLE review_revisions ADD COLUMN timing TEXT NOT NULL DEFAULT 'decision' CHECK(timing IN ('decision', 'record'))`;
    yield* sql`UPDATE review_revisions SET verdict = json_set(verdict, '$.coverage', (SELECT json_group_array(json(CASE WHEN json_extract(value, '$.left.owner.kind') = 'nobody' THEN json_remove(value, '$.left.owner') ELSE value END)) FROM json_each(json_extract(verdict, '$.coverage')))) WHERE json_type(verdict, '$.coverage') = 'array'`;
  }),
  '008_review_agent_feedback': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE review_agent_feedback (
      review_id TEXT PRIMARY KEY NOT NULL REFERENCES reviews(review_id) ON DELETE CASCADE,
      session TEXT NOT NULL CHECK(json_valid(session)),
      delivery TEXT CHECK(delivery IS NULL OR json_valid(delivery))
    )`;
  }),
  '001_adopt_legacy_schema': Effect.void,
  '002_project_review_revisions': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`DROP TABLE review_proof_files`;
    yield* sql`DROP TABLE reviews`;
    yield* sql`DROP TABLE reviewed_layers`;
    yield* sql`CREATE TABLE reviews (
      review_id TEXT PRIMARY KEY NOT NULL,
      project_id TEXT NOT NULL,
      common_directory TEXT NOT NULL,
      branch TEXT NOT NULL,
      pull_request TEXT,
      pull_request_number INTEGER,
      state TEXT NOT NULL CHECK(state IN ('open', 'closed')),
      latest_revision INTEGER NOT NULL CHECK(latest_revision > 0)
    )`;
    yield* sql`CREATE UNIQUE INDEX reviews_open_pr ON reviews(project_id, pull_request_number) WHERE state = 'open' AND pull_request IS NOT NULL`;
    yield* sql`CREATE UNIQUE INDEX reviews_open_branch ON reviews(project_id, branch) WHERE state = 'open' AND pull_request IS NULL`;
    yield* sql`CREATE TABLE review_seen (
      review_id TEXT PRIMARY KEY NOT NULL REFERENCES reviews(review_id) ON DELETE CASCADE,
      last_seen_revision INTEGER NOT NULL CHECK(last_seen_revision >= 0)
    )`;
    yield* sql`CREATE TABLE review_revisions (
      review_id TEXT NOT NULL REFERENCES reviews(review_id) ON DELETE CASCADE,
      revision INTEGER NOT NULL CHECK(revision > 0),
      project_id TEXT NOT NULL,
      common_directory TEXT NOT NULL,
      worktree_id TEXT NOT NULL,
      worktree_path TEXT NOT NULL,
      worktree_name TEXT NOT NULL,
      branch TEXT NOT NULL,
      head_oid TEXT NOT NULL,
      base TEXT NOT NULL,
      base_oid TEXT NOT NULL,
      merge_base_oid TEXT NOT NULL,
      published_at TEXT NOT NULL,
      active INTEGER NOT NULL CHECK(active IN (0, 1)),
      files TEXT NOT NULL,
      not_explained TEXT NOT NULL,
      verdict TEXT NOT NULL,
      summary_html TEXT NOT NULL,
      summary_token TEXT NOT NULL UNIQUE,
      summary_secret TEXT NOT NULL,
      diagram TEXT,
      layers TEXT NOT NULL,
      proof TEXT,
      PRIMARY KEY(review_id, revision)
    )`;
    yield* sql`CREATE TABLE review_proof_files (
      review_id TEXT NOT NULL,
      revision INTEGER NOT NULL,
      id TEXT NOT NULL,
      media_type TEXT NOT NULL,
      bytes BLOB NOT NULL,
      PRIMARY KEY(review_id, revision, id),
      FOREIGN KEY(review_id, revision) REFERENCES review_revisions(review_id, revision) ON DELETE CASCADE
    )`;
    yield* sql`CREATE TABLE reviewed_layers (
      review_id TEXT NOT NULL REFERENCES reviews(review_id) ON DELETE CASCADE,
      layer_id TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      reviewed_at TEXT NOT NULL,
      PRIMARY KEY(review_id, layer_id, fingerprint)
    )`;
    yield* sql`CREATE TABLE new_reviewed_files (
      worktree_id TEXT REFERENCES worktree_presence(worktree_id) ON DELETE CASCADE,
      review_id TEXT REFERENCES reviews(review_id) ON DELETE CASCADE,
      scope TEXT NOT NULL,
      branch TEXT NOT NULL,
      path TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      reviewed_at TEXT NOT NULL,
      stale INTEGER NOT NULL,
      CHECK((worktree_id IS NULL) != (review_id IS NULL))
    )`;
    yield* sql`INSERT INTO new_reviewed_files SELECT worktree_id, NULL, scope, branch, path, fingerprint, reviewed_at, stale FROM reviewed_files`;
    yield* sql`DROP TABLE reviewed_files`;
    yield* sql`ALTER TABLE new_reviewed_files RENAME TO reviewed_files`;
    yield* sql`CREATE UNIQUE INDEX reviewed_files_worktree_key ON reviewed_files(worktree_id, scope, branch, path) WHERE worktree_id IS NOT NULL`;
    yield* sql`CREATE UNIQUE INDEX reviewed_files_review_key ON reviewed_files(review_id, path, fingerprint) WHERE review_id IS NOT NULL`;
    yield* sql`CREATE TABLE new_comment_threads (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
      id TEXT NOT NULL UNIQUE,
      worktree_id TEXT REFERENCES worktree_presence(worktree_id) ON DELETE CASCADE,
      review_id TEXT REFERENCES reviews(review_id) ON DELETE CASCADE,
      source_worktree_id TEXT NOT NULL,
      review_revision INTEGER,
      head_oid TEXT,
      anchor TEXT NOT NULL,
      resolved INTEGER NOT NULL,
      revision INTEGER NOT NULL,
      last_agent_revision INTEGER,
      size_bytes INTEGER NOT NULL,
      CHECK((worktree_id IS NULL) != (review_id IS NULL)),
      CHECK((review_id IS NULL AND review_revision IS NULL AND head_oid IS NULL) OR (review_id IS NOT NULL AND review_revision IS NOT NULL AND head_oid IS NOT NULL)),
      FOREIGN KEY(review_id, review_revision) REFERENCES review_revisions(review_id, revision) ON DELETE CASCADE
    )`;
    yield* sql`INSERT INTO new_comment_threads SELECT sequence, id, worktree_id, NULL, worktree_id, NULL, NULL, anchor, resolved, revision, last_agent_revision, size_bytes FROM comment_threads`;
    yield* sql`CREATE TABLE new_comment_messages (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
      id TEXT NOT NULL,
      thread_id TEXT NOT NULL REFERENCES new_comment_threads(id) ON DELETE CASCADE,
      worktree_id TEXT,
      body TEXT NOT NULL,
      author TEXT NOT NULL,
      created_at TEXT,
      edited_at TEXT
    )`;
    yield* sql`INSERT INTO new_comment_messages SELECT sequence, id, thread_id, worktree_id, body, author, created_at, edited_at FROM comment_messages`;
    yield* sql`DROP TABLE comment_messages`;
    yield* sql`DROP TABLE comment_threads`;
    yield* sql`ALTER TABLE new_comment_threads RENAME TO comment_threads`;
    yield* sql`ALTER TABLE new_comment_messages RENAME TO comment_messages`;
    yield* sql`CREATE INDEX comment_threads_worktree ON comment_threads(worktree_id)`;
    yield* sql`CREATE INDEX comment_threads_review ON comment_threads(review_id)`;
    yield* sql`CREATE INDEX comment_messages_id ON comment_messages(id)`;
    yield* sql`CREATE INDEX comment_messages_thread ON comment_messages(thread_id, sequence)`;
  }),
  '004_archive_reviews': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`ALTER TABLE reviews ADD COLUMN archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0, 1))`;
  }),
  '005_review_git_settings': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE review_git_settings (
      singleton INTEGER PRIMARY KEY NOT NULL CHECK(singleton = 1),
      revision INTEGER NOT NULL CHECK(revision > 0),
      settings TEXT NOT NULL
    )`;
  }),
  '003_project_github_accounts': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE project_github_accounts (
      project_id TEXT PRIMARY KEY NOT NULL REFERENCES inventory_projects(id) ON DELETE CASCADE,
      repository TEXT NOT NULL, detected TEXT, override TEXT
    )`;
  }),
  '007_sharing_management': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`ALTER TABLE devices ADD COLUMN can_manage_sharing INTEGER NOT NULL DEFAULT 0 CHECK(can_manage_sharing IN (0, 1))`;
    yield* sql`ALTER TABLE pairing_grants ADD COLUMN can_manage_sharing INTEGER NOT NULL DEFAULT 0 CHECK(can_manage_sharing IN (0, 1))`;
  }),
  '006_environment_icon': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE environment_icon (
      singleton INTEGER PRIMARY KEY NOT NULL CHECK(singleton = 1),
      icon TEXT NOT NULL
    )`;
  }),
  '009_push_registrations': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE push_registrations (
      device_id TEXT PRIMARY KEY NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
      token TEXT NOT NULL,
      platform TEXT NOT NULL CHECK(platform IN ('ios', 'android')),
      kinds TEXT NOT NULL CHECK(json_valid(kinds))
    )`;
  }),
});

export const readLegacyMigrations = Effect.fn('Storage.readLegacyMigrations')(
  function* () {
    const fs = yield* FileSystem.FileSystem;
    const directory = new URL('../../drizzle/', import.meta.url);
    const journal = yield* fs.readFileString(
      fileURLToPath(new URL('meta/_journal.json', directory)),
    );
    const { entries } = yield* Schema.decodeEffect(journalSchema)(journal);
    return yield* Effect.forEach(entries, (entry) =>
      Effect.gen(function* () {
        const source = yield* fs.readFileString(
          fileURLToPath(new URL(`${entry.tag}.sql`, directory)),
        );
        return {
          id: entry.idx,
          tag: entry.tag,
          timestamp: entry.when,
          hash: createHash('sha256').update(source).digest('hex'),
          sql: source.split('--> statement-breakpoint'),
        };
      }),
    );
  },
);

type LegacyMigration = Effect.Success<
  ReturnType<typeof readLegacyMigrations>
>[number];

function appliedHashes(database: DatabaseSync): readonly string[] {
  return Schema.decodeUnknownSync(hashRowsSchema)(
    database
      .prepare('SELECT hash FROM __drizzle_migrations ORDER BY rowid')
      .all(),
  ).map((entry) => entry.hash);
}

function assertNativeMigrationHistory(
  database: DatabaseSync,
  available: readonly Migrator.ResolvedMigration[],
) {
  const objects = database
    .prepare(
      "SELECT type FROM sqlite_master WHERE name = 'porcelain_migrations'",
    )
    .all();
  if (objects.length === 0) return;
  try {
    if (objects.length !== 1 || objects[0]?.type !== 'table')
      throw new UnsupportedDatabaseVersionError({
        version: 'invalid native migration table',
      });
    const columns = Schema.decodeUnknownSync(nativeColumnSchema)(
      database.prepare('PRAGMA table_info(porcelain_migrations)').all(),
    );
    const expectedColumns = ['migration_id', 'name', 'created_at'];
    if (
      columns.length !== expectedColumns.length ||
      expectedColumns.some(
        (name) => !columns.some((column) => column.name === name),
      )
    )
      throw new UnsupportedDatabaseVersionError({
        version: 'invalid native migration table',
      });
    const createdAt = columns.find((column) => column.name === 'created_at');
    if (
      createdAt?.notnull === 1 &&
      (createdAt.dflt_value === null ||
        database.prepare(`SELECT ${createdAt.dflt_value} AS value`).get()
          ?.value === null)
    )
      throw new UnsupportedDatabaseVersionError({
        version: 'invalid native migration timestamp',
      });
    const history = Schema.decodeUnknownSync(nativeHistorySchema)(
      database
        .prepare(
          'SELECT migration_id, name FROM porcelain_migrations ORDER BY migration_id',
        )
        .all(),
    );
    if (
      history.some(
        (entry, index) =>
          entry.migration_id !== available[index]?.[0] ||
          entry.name !== available[index]?.[1],
      )
    )
      throw new UnsupportedDatabaseVersionError({
        version: 'incompatible native migration history',
      });
  } catch (error) {
    if (reportsDamage(error)) throw error;
    throw new UnsupportedDatabaseVersionError({
      version: 'incompatible native migration history',
    });
  }
}

function assertMigrationHistory(
  database: DatabaseSync,
  shipped: readonly LegacyMigration[],
) {
  const tables = Schema.decodeUnknownSync(tableRowsSchema)(
    database
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
      )
      .all(),
  );
  if (!tables.some((table) => table.name === '__drizzle_migrations')) {
    const version = Schema.decodeUnknownSync(versionRowsSchema)(
      database.prepare('PRAGMA user_version').all(),
    );
    if (tables.length > 0 || version[0]?.user_version !== 0)
      throw new UnsupportedDatabaseVersionError({
        version: 'untracked schema',
      });
    return;
  }
  const applied = appliedHashes(database);
  if (
    (applied.length === 0 && tables.length > 1) ||
    applied.some((hash, index) => hash !== shipped[index]?.hash)
  )
    throw new UnsupportedDatabaseVersionError({
      version: 'incompatible migration history',
    });
}

export const upgradeLegacyDatabase = Effect.fn('Storage.upgradeLegacyDatabase')(
  function* (
    filename: string,
    options: { worktreeIdLength: number; busyTimeoutMs: number },
  ) {
    const shipped = yield* readLegacyMigrations();
    const available = yield* nativeMigrations;
    const path = yield* Path.Path;
    yield* Effect.acquireUseRelease(
      Effect.sync(() => new DatabaseSync(filename)),
      Effect.fnUntraced(function* (database) {
        yield* Effect.sync(() => {
          assertNativeMigrationHistory(database, available);
          assertMigrationHistory(database, shipped);
          database.exec(`PRAGMA busy_timeout = ${options.busyTimeoutMs}`);
        });
        yield* copyBeforeMigrating(
          database,
          path.dirname(filename),
          Math.max(...available.map(([id]) => id)),
        );
        yield* Effect.sync(() => {
          database.exec('PRAGMA journal_mode = WAL');
          database.function(
            'porcelain_worktree_id',
            { deterministic: true },
            (projectId, metadataIdentity) =>
              typeof projectId === 'string' &&
              typeof metadataIdentity === 'string'
                ? worktreeIdV1(
                    projectId,
                    metadataIdentity,
                    options.worktreeIdLength,
                  )
                : null,
          );
          database.exec('PRAGMA foreign_keys = OFF');
          database.exec('BEGIN IMMEDIATE');
          try {
            database.exec(
              'CREATE TABLE IF NOT EXISTS __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)',
            );
            const record = database.prepare(
              'INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)',
            );
            for (const migration of shipped.slice(
              appliedHashes(database).length,
            )) {
              for (const statement of migration.sql) database.exec(statement);
              record.run(migration.hash, migration.timestamp);
            }
            if (
              database
                .prepare(
                  "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'porcelain_git_action_execution_v1'",
                )
                .get()
            )
              database.exec(
                'DELETE FROM porcelain_git_action_execution_v1 WHERE request_id NOT IN (SELECT request_id FROM git_action_receipts)',
              );
            if (database.prepare('PRAGMA foreign_key_check').all().length > 0)
              throw new UnsupportedDatabaseVersionError({
                version: 'orphaned rows',
              });
            database.exec('COMMIT');
          } catch (error) {
            database.exec('ROLLBACK');
            throw error;
          }
        });
      }),
      (database) => Effect.sync(() => database.close()),
    );
  },
);
