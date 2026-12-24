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
