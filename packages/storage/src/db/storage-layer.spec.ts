import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { NodeServices } from '@effect/platform-node';
import { Layer, ManagedRuntime } from 'effect';
import {
  EnvironmentIdentityReader,
  DeviceStore,
} from '@porcelain/access/ports';
import { InventoryStore } from '@porcelain/projects/ports';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import { storageLayer } from './storage-layer.ts';

const environmentId = '782d54c7-335c-4ad4-b56f-29933e0f3355';
const at = '2026-01-01T00:00:00.000Z';

let directory: string;
let file: string;
beforeEach(() => {
  directory = mkdtempSync(join(temporaryRoot, 'porcelain-storage-'));
  file = join(directory, 'inventory.sqlite');
});
afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

function runtime() {
  return ManagedRuntime.make(
    storageLayer(directory, { busyTimeoutMs: 5000 }).pipe(
      Layer.provide(NodeServices.layer),
    ),
  );
}

async function open() {
  const session = runtime();
  try {
    return await session.runPromise(
      EnvironmentIdentityReader.use((reader) => reader.environmentId()),
    );
  } finally {
    await session.dispose();
  }
}

function edit(sql: string) {
  using database = new DatabaseSync(file);
  database.exec(sql);
}

function walkthroughs() {
  using database = new DatabaseSync(file, { readOnly: true });
  const worktrees = (table: string) =>
    database
      .prepare(`SELECT worktree_id FROM ${table} ORDER BY worktree_id`)
      .all()
      .map((row) => row.worktree_id);
  const kept = worktrees('walkthrough_runs');
  expect(worktrees('walkthrough_messages')).toEqual(kept);
  expect(worktrees('walkthrough_decisions')).toEqual(kept);
  expect(
    database
      .prepare('SELECT run_id FROM walkthrough_evidence ORDER BY run_id')
      .all()
      .map((row) => row.run_id),
  ).toEqual(kept.map((worktree) => `run-${String(worktree)}`));
  expect(
    database
      .prepare('SELECT count(*) AS count FROM walkthrough_automatic')
      .get()?.count,
  ).toBe(5);
  return kept;
}

describe('storageLayer', () => {
  it('keeps the identity, devices and projects of a database that already has the starting layout and older history', async () => {
    await open();
    edit(`INSERT INTO porcelain_migrations (migration_id, name) VALUES (1, 'adopt_legacy_schema'), (22, 'writer_profiles');
      CREATE TABLE __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric);
      UPDATE environment SET id = '${environmentId}';
      INSERT INTO inventory_projects VALUES ('project', 'Preserved project', 1, '/repo/.git', 'repository', 1, 4);
      INSERT INTO devices (id, label, platform, secret_hash, created_at, last_seen_at) VALUES ('device', 'Owner tablet', 'ios', 'hash', '${at}', '${at}');`);
    const session = runtime();
    try {
      expect(
        await session.runPromise(
          EnvironmentIdentityReader.use((reader) => reader.environmentId()),
        ),
      ).toBe(environmentId);
      expect(
        await session.runPromise(InventoryStore.use((store) => store.read())),
      ).toMatchObject({ projects: [{ id: 'project' }] });
      expect(
        await session.runPromise(DeviceStore.use((store) => store.list())),
      ).toMatchObject([{ id: 'device', label: 'Owner tablet' }]);
    } finally {
      await session.dispose();
    }
  });

  it('deletes the Walkthroughs whose worktree record is gone, keeps the others, and from then on deletes them with their worktree', async () => {
    await open();
    edit(`DROP TABLE walkthrough_overviews;
      DROP TRIGGER walkthrough_runs_follow_worktree;
      ALTER TABLE walkthrough_runs DROP COLUMN opened;
      ALTER TABLE devices DROP COLUMN push_token;
      ALTER TABLE devices ADD route_inferred INTEGER DEFAULT false NOT NULL;
      DELETE FROM porcelain_migrations WHERE migration_id > 23;
      INSERT INTO inventory_projects VALUES ('kept', 'Kept', 1, '/kept/.git', 'kept', 1, 0), ('leaving', 'Leaving', 1, '/leaving/.git', 'leaving', 1, 1);
      INSERT INTO worktree_presence VALUES ('live', 'kept', NULL, 0), ('missing', 'kept', '${at}', 0), ('preserved', 'kept', NULL, 1), ('other', 'leaving', NULL, 0);`);
    for (const worktree of ['live', 'missing', 'preserved', 'other', 'gone'])
      edit(`INSERT INTO walkthrough_runs (id, worktree_id, head_oid, status, payload) VALUES ('run-${worktree}', '${worktree}', 'head', 'ready', '{}');
        INSERT INTO walkthrough_evidence VALUES ('run-${worktree}', 'asset', 'image/png', 'Caption', x'01');
        INSERT INTO walkthrough_messages (id, run_id, worktree_id, text, created_at, answer) VALUES ('message-${worktree}', 'run-${worktree}', '${worktree}', 'Why?', '${at}', '{}');
        INSERT INTO walkthrough_decisions VALUES ('run-${worktree}', '${worktree}', 1, 1, NULL, '{}', '${at}');
        INSERT INTO walkthrough_automatic VALUES ('pull-${worktree}', 'run-${worktree}');`);

    await open();
    expect(walkthroughs()).toEqual(['live', 'missing', 'other', 'preserved']);

    edit("DELETE FROM inventory_projects WHERE id = 'leaving'");
    expect(walkthroughs()).toEqual(['live', 'missing', 'preserved']);

    edit("DELETE FROM worktree_presence WHERE worktree_id = 'missing'");
    expect(walkthroughs()).toEqual(['live', 'preserved']);
  });

  it('counts the walkthroughs finished before the update as opened', async () => {
    await open();
    edit(`DROP TABLE walkthrough_overviews;
      DELETE FROM porcelain_migrations WHERE migration_id > 24;
      ALTER TABLE walkthrough_runs DROP COLUMN opened;
      ALTER TABLE devices DROP COLUMN push_token;
      ALTER TABLE devices ADD route_inferred INTEGER DEFAULT false NOT NULL;
      INSERT INTO walkthrough_runs (id, worktree_id, head_oid, status, payload)
        SELECT value, 'worktree', 'head', value, '{}' FROM json_each('["ready", "failed", "running"]');`);
    await open();
    using database = new DatabaseSync(file);
    expect(
      database
        .prepare('SELECT id, opened FROM walkthrough_runs ORDER BY sequence')
        .all(),
    ).toEqual([
      { id: 'ready', opened: 1 },
      { id: 'failed', opened: 1 },
      { id: 'running', opened: 0 },
    ]);
  });

  it.each([
    {
      history: 'a database last opened by an older version',
      sql: "DELETE FROM porcelain_migrations; INSERT INTO porcelain_migrations (migration_id, name) VALUES (22, 'writer_profiles')",
      message: 'Start Porcelain 1.7.1 once',
    },
    {
      history: 'tables without any recorded version',
      sql: 'DROP TABLE porcelain_migrations',
      message: 'Start Porcelain 1.7.1 once',
    },
    {
      history: 'a database opened by a newer version',
      sql: "INSERT INTO porcelain_migrations (migration_id, name) VALUES (999, 'future_schema')",
      message: 'a newer version wrote it. Update Porcelain',
    },
  ])('refuses $history and changes nothing', async ({ sql, message }) => {
    await open();
    edit(sql);
    const before = readFileSync(file);
    await expect(open()).rejects.toThrow(message);
    expect(readFileSync(file)).toEqual(before);
  });

  it.each([
    ['is not a database', 0],
    ['has a damaged page', 4096],
  ])('names the file when it %s, and leaves it in place', async (_, offset) => {
    await open();
    const bytes = readFileSync(file);
    bytes.fill(0x5a, offset);
    writeFileSync(file, bytes);
    await expect(open()).rejects.toThrow(`The database at ${file} is damaged`);
    expect(readFileSync(file)).toEqual(bytes);
  });
});
