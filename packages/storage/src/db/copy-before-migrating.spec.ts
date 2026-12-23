import { NodeServices } from '@effect/platform-node';
import { EnvironmentIdentityReader } from '@porcelain/access/ports';
import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { Effect, Layer, ManagedRuntime } from 'effect';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import { prepareNativeDatabase } from '../../spec/kit/native-database.ts';
import { copyBeforeMigrating } from './copy-before-migrating.ts';
import { storageLayer } from './storage-layer.ts';

let directory: string;
beforeEach(() => {
  directory = mkdtempSync(join(temporaryRoot, 'porcelain-database-copy-'));
});
afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

async function open() {
  const session = ManagedRuntime.make(
    storageLayer(directory, {
      worktreeIdLength: 32,
      busyTimeoutMs: 5000,
    }).pipe(Layer.provide(NodeServices.layer)),
  );
  try {
    return await session.runPromise(
      EnvironmentIdentityReader.use((reader) => reader.environmentId()),
    );
  } finally {
    await session.dispose();
  }
}

function readEnvironment(file: string) {
  using database = new DatabaseSync(file, { readOnly: true });
  return {
    version: database
      .prepare('SELECT max(migration_id) AS version FROM porcelain_migrations')
      .get()?.version,
    id: database.prepare('SELECT id FROM environment').get()?.id,
  };
}

const copies = () => readdirSync(join(directory, 'backups')).sort();

describe('copyBeforeMigrating', () => {
  it('leaves a copy of the database as it was before the update, and none when nothing changes', async () => {
    const file = await prepareNativeDatabase(directory, 22);
    using database = new DatabaseSync(file);
    database.exec(
      "INSERT INTO environment (singleton, id) VALUES (1, '782d54c7-335c-4ad4-b56f-29933e0f3355')",
    );
    const id = await open();
    expect(id).toBe('782d54c7-335c-4ad4-b56f-29933e0f3355');
    expect(copies()).toEqual(['inventory-022-to-023.sqlite']);
    expect(
      readEnvironment(
        join(directory, 'backups', 'inventory-022-to-023.sqlite'),
      ),
    ).toEqual({ version: 22, id });
    expect(readEnvironment(file)).toEqual({ version: 23, id });
    rmSync(join(directory, 'backups'), { recursive: true });
    await open();
    expect(readdirSync(directory)).not.toContain('backups');
  });

  it('changes nothing when the copy cannot be written', async () => {
    const file = await prepareNativeDatabase(directory, 22);
    writeFileSync(join(directory, 'backups'), 'in the way');
    await expect(open()).rejects.toThrow('The database was not changed.');
    using database = new DatabaseSync(file, { readOnly: true });
    expect(
      database
        .prepare(
          'SELECT max(migration_id) AS version FROM porcelain_migrations',
        )
        .get(),
    ).toEqual({ version: 22 });
  });

  it('keeps the three newest copies and never touches other files', async () => {
    mkdirSync(join(directory, 'backups'));
    for (const name of [
      'inventory-019-to-020.sqlite',
      'inventory-020-to-021.sqlite',
      'inventory-021-to-022.sqlite',
      'mine.sqlite',
    ])
      writeFileSync(join(directory, 'backups', name), name);
    const file = await prepareNativeDatabase(directory, 22);
    using database = new DatabaseSync(file);
    await Effect.runPromise(
      copyBeforeMigrating(database, directory, 23).pipe(
        Effect.provide(NodeServices.layer),
      ),
    );
    expect(copies()).toEqual([
      'inventory-020-to-021.sqlite',
      'inventory-021-to-022.sqlite',
      'inventory-022-to-023.sqlite',
      'mine.sqlite',
    ]);
  });

  it('names the newest copy when the database is damaged', async () => {
    const file = await prepareNativeDatabase(directory, 22);
    await open();
    const bytes = readFileSync(file);
    writeFileSync(file, bytes.fill(0x5a));
    await expect(open()).rejects.toThrow(
      `Then copy ${join(directory, 'backups', 'inventory-022-to-023.sqlite')} to that name`,
    );
  });
});
