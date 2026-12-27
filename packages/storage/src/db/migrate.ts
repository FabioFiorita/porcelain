import { DatabaseSync } from 'node:sqlite';
import { Effect, Path, Schema } from 'effect';
import { Migrator, SqlClient } from 'effect/sql';
import { UnsupportedDatabaseVersionError } from '../errors/unsupported-database-version-error.ts';
import { copyBeforeMigrating } from './copy-before-migrating.ts';

const objectsSchema = Schema.Array(
  Schema.Struct({ type: Schema.String, name: Schema.String }),
);
const historySchema = Schema.Array(
  Schema.Struct({ migration_id: Schema.Int, name: Schema.String }),
);

export const nativeMigrations = Migrator.fromRecord({
  '023_drop_git_action_history': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE environment (
      singleton INTEGER PRIMARY KEY NOT NULL,
      id TEXT NOT NULL,
      CONSTRAINT environment_singleton CHECK(singleton = 1)
    )`;
    yield* sql`CREATE TABLE environment_name (
      singleton INTEGER PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      CONSTRAINT environment_name_singleton CHECK(singleton = 1)
    )`;
    yield* sql`CREATE TABLE environment_icon (
      singleton INTEGER PRIMARY KEY NOT NULL CHECK(singleton = 1),
      icon TEXT NOT NULL
    )`;
    yield* sql`CREATE TABLE remote_access (
      singleton INTEGER PRIMARY KEY NOT NULL,
      lan INTEGER NOT NULL,
      lan_interface TEXT,
      lan_subnet TEXT,
      lan_gateway TEXT,
      lan_gateway_hardware TEXT,
      tailnet INTEGER NOT NULL,
      tailnet_hostname TEXT,
      tailnet_port INTEGER,
      cloudflare INTEGER NOT NULL,
      cloudflare_hostname TEXT,
      CONSTRAINT remote_access_singleton CHECK(singleton = 1),
      CONSTRAINT remote_access_lan_network CHECK((lan_interface IS NULL) = (lan_subnet IS NULL)),
      CONSTRAINT remote_access_tailnet_hostname CHECK(tailnet = 0 OR tailnet_hostname IS NOT NULL),
      CONSTRAINT remote_access_cloudflare_hostname CHECK(cloudflare = 0 OR cloudflare_hostname IS NOT NULL)
    )`;
    yield* sql`CREATE TABLE devices (
      id TEXT PRIMARY KEY NOT NULL,
      label TEXT NOT NULL,
      platform TEXT NOT NULL,
      secret_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      last_seen_address TEXT,
      revoked_at TEXT,
      route TEXT DEFAULT 'loopback' NOT NULL,
      route_inferred INTEGER DEFAULT false NOT NULL,
      trusted INTEGER DEFAULT false NOT NULL,
      can_edit_ways_in INTEGER DEFAULT false NOT NULL,
      can_manage_sharing INTEGER NOT NULL DEFAULT 0 CHECK(can_manage_sharing IN (0, 1))
    )`;
    yield* sql`CREATE TABLE pairing_grants (
      id TEXT PRIMARY KEY NOT NULL,
      label TEXT NOT NULL,
      secret_hash TEXT NOT NULL,
      addresses TEXT DEFAULT '[]' NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      redeemed_at TEXT,
      revoked_at TEXT,
      trusted INTEGER DEFAULT false NOT NULL,
      can_manage_sharing INTEGER NOT NULL DEFAULT 0 CHECK(can_manage_sharing IN (0, 1))
    )`;
    yield* sql`CREATE INDEX pairing_grants_expires ON pairing_grants (expires_at)`;
    yield* sql`CREATE TABLE inventory_projects (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      named_by_owner INTEGER NOT NULL,
      common_directory TEXT NOT NULL,
      repository_identity TEXT NOT NULL,
      available INTEGER NOT NULL,
      position INTEGER NOT NULL,
      CONSTRAINT project_id_present CHECK(id IS NOT NULL),
      CONSTRAINT project_available CHECK(available IN (0, 1)),
      CONSTRAINT project_named_by_owner CHECK(named_by_owner IN (0, 1))
    )`;
    yield* sql`CREATE UNIQUE INDEX inventory_projects_repository_identity_unique ON inventory_projects (repository_identity)`;
    yield* sql`CREATE TABLE worktree_presence (
      worktree_id TEXT PRIMARY KEY NOT NULL,
      project_id TEXT NOT NULL,
      missing_since TEXT,
      preserved INTEGER NOT NULL DEFAULT 0 CHECK(preserved IN (0, 1)),
      FOREIGN KEY (project_id) REFERENCES inventory_projects(id) ON DELETE CASCADE
    )`;
    yield* sql`CREATE INDEX worktree_presence_project ON worktree_presence (project_id)`;
    yield* sql`CREATE TABLE project_file_preferences (
      project_id TEXT NOT NULL,
      path TEXT NOT NULL,
      pinned INTEGER NOT NULL,
      hidden INTEGER NOT NULL,
      PRIMARY KEY(project_id, path),
      FOREIGN KEY (project_id) REFERENCES inventory_projects(id) ON DELETE CASCADE,
      CONSTRAINT project_preference_pinned CHECK(pinned IN (0, 1)),
      CONSTRAINT project_preference_hidden CHECK(hidden IN (0, 1))
    )`;
    yield* sql`CREATE TABLE project_github_accounts (
      project_id TEXT PRIMARY KEY NOT NULL REFERENCES inventory_projects(id) ON DELETE CASCADE,
      repository TEXT NOT NULL,
      detected TEXT,
      override TEXT
    )`;
    yield* sql`CREATE TABLE review_git_settings (
      singleton INTEGER PRIMARY KEY NOT NULL CHECK(singleton = 1),
      revision INTEGER NOT NULL CHECK(revision > 0),
      settings TEXT NOT NULL
    )`;
    yield* sql`CREATE TABLE walkthrough_runs (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      worktree_id TEXT NOT NULL,
      head_oid TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('queued', 'running', 'ready', 'failed')),
      payload TEXT NOT NULL CHECK(json_valid(payload))
    )`;
    yield* sql`CREATE TABLE walkthrough_evidence (
      run_id TEXT NOT NULL REFERENCES walkthrough_runs(id) ON DELETE CASCADE,
      asset_id TEXT NOT NULL,
      media_type TEXT NOT NULL,
      caption TEXT NOT NULL,
      bytes BLOB NOT NULL,
      PRIMARY KEY(run_id, asset_id)
    )`;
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
      answer TEXT NOT NULL CHECK(json_valid(answer)),
      writer TEXT CHECK(writer IS NULL OR json_valid(writer))
    )`;
    yield* sql`CREATE INDEX walkthrough_messages_worktree ON walkthrough_messages(worktree_id, sequence)`;
    yield* sql`CREATE INDEX walkthrough_messages_answering ON walkthrough_messages(sequence) WHERE answer_status = 'answering'`;
    yield* sql`CREATE TABLE walkthrough_default_writer (
      singleton INTEGER PRIMARY KEY CHECK(singleton = 1),
      payload TEXT NOT NULL CHECK(json_valid(payload))
    )`;
    yield* sql`CREATE TABLE walkthrough_settings (
      project_id TEXT PRIMARY KEY REFERENCES inventory_projects(id) ON DELETE CASCADE,
      payload TEXT NOT NULL CHECK(json_valid(payload))
    )`;
    yield* sql`CREATE TABLE walkthrough_pull_titles (
      project_id TEXT NOT NULL REFERENCES inventory_projects(id) ON DELETE CASCADE,
      branch TEXT NOT NULL,
      title TEXT NOT NULL,
      PRIMARY KEY(project_id, branch)
    )`;
    yield* sql`CREATE TABLE walkthrough_automatic (
      pr_key TEXT PRIMARY KEY,
      run_id TEXT REFERENCES walkthrough_runs(id) ON DELETE SET NULL
    )`;
    yield* sql`CREATE TABLE reviewed_files (
      worktree_id TEXT NOT NULL REFERENCES worktree_presence(worktree_id) ON DELETE CASCADE,
      scope TEXT NOT NULL,
      branch TEXT NOT NULL,
      path TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      reviewed_at TEXT NOT NULL,
      stale INTEGER NOT NULL,
      UNIQUE(worktree_id, scope, branch, path)
    )`;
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
    yield* sql`CREATE TABLE writer_profiles (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      provider TEXT NOT NULL,
      home TEXT NOT NULL,
      executable TEXT NOT NULL
    )`;
  }),
  '024_walkthroughs_follow_worktree': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`DELETE FROM walkthrough_runs WHERE NOT EXISTS (
      SELECT 1 FROM worktree_presence WHERE worktree_presence.worktree_id = walkthrough_runs.worktree_id
    )`;
    yield* sql`CREATE TRIGGER walkthrough_runs_follow_worktree AFTER DELETE ON worktree_presence BEGIN
      DELETE FROM walkthrough_runs WHERE worktree_id = OLD.worktree_id;
    END`;
  }),
  '025_walkthrough_opened': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`ALTER TABLE walkthrough_runs ADD COLUMN opened INTEGER NOT NULL DEFAULT 0 CHECK(opened IN (0, 1))`;
    yield* sql`UPDATE walkthrough_runs SET opened = 1 WHERE status IN ('ready', 'failed')`;
  }),
  '026_device_push_token': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`ALTER TABLE devices ADD push_token TEXT`;
  }),
  '027_drop_inferred_route': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`ALTER TABLE devices DROP COLUMN route_inferred`;
  }),
  '028_walkthrough_overviews': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE walkthrough_overviews (
      worktree_id TEXT NOT NULL REFERENCES worktree_presence(worktree_id) ON DELETE CASCADE,
      branch TEXT NOT NULL,
      page TEXT CHECK(page IS NULL OR json_valid(page)),
      html TEXT,
      claims TEXT CHECK(claims IS NULL OR json_valid(claims)),
      PRIMARY KEY(worktree_id, branch),
      CHECK((page IS NULL) = (html IS NULL))
    )`;
  }),
});

function assertMigrationHistory(
  database: DatabaseSync,
  available: readonly Migrator.ResolvedMigration[],
) {
  const objects = Schema.decodeUnknownSync(objectsSchema)(
    database
      .prepare(
        "SELECT type, name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'",
      )
      .all(),
  );
  const ledger = objects.some(
    ({ type, name }) => type === 'table' && name === 'porcelain_migrations',
  );
  const history = ledger
    ? Schema.decodeUnknownSync(historySchema)(
        database
          .prepare(
            'SELECT migration_id, name FROM porcelain_migrations ORDER BY migration_id',
          )
          .all(),
      )
    : [];
  const neverFilled = history.length === 0 && objects.length === Number(ledger);
  if (neverFilled) return;
  const start = Math.min(...available.map(([id]) => id));
  if ((history.at(-1)?.migration_id ?? 0) < start)
    throw new UnsupportedDatabaseVersionError({ writtenBy: 'older' });
  if (
    history
      .filter((entry) => entry.migration_id >= start)
      .some(
        (entry, index) =>
          entry.migration_id !== available[index]?.[0] ||
          entry.name !== available[index]?.[1],
      )
  )
    throw new UnsupportedDatabaseVersionError({ writtenBy: 'newer' });
}

export const prepareDatabase = Effect.fn('Storage.prepareDatabase')(function* (
  filename: string,
  options: { busyTimeoutMs: number },
) {
  const available = yield* nativeMigrations;
  const path = yield* Path.Path;
  yield* Effect.acquireUseRelease(
    Effect.sync(() => new DatabaseSync(filename)),
    Effect.fnUntraced(function* (database) {
      yield* Effect.sync(() => {
        database.exec(`PRAGMA busy_timeout = ${options.busyTimeoutMs}`);
        assertMigrationHistory(database, available);
      });
      yield* copyBeforeMigrating(
        database,
        path.dirname(filename),
        Math.max(...available.map(([id]) => id)),
      );
    }),
    (database) => Effect.sync(() => database.close()),
  );
});
