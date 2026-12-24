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

const next = 999;
function nameOfNextCopy() {
  const { version } = readEnvironment(join(directory, 'inventory.sqlite'));
  return `inventory-${String(version).padStart(3, '0')}-to-${next}.sqlite`;
}
const copies = () => readdirSync(join(directory, 'backups')).sort();

async function copyFor(version: number) {
  using database = new DatabaseSync(join(directory, 'inventory.sqlite'));
  await Effect.runPromise(
    copyBeforeMigrating(database, directory, version).pipe(
      Effect.provide(NodeServices.layer),
    ),
  );
}

describe('copyBeforeMigrating', () => {
  it('leaves a copy of the database as it was before the update, and none when nothing changes', async () => {
    const id = await open();
    const before = readEnvironment(join(directory, 'inventory.sqlite'));
    expect(before.id).toBe(id);
    await open();
    expect(readdirSync(directory)).not.toContain('backups');
    await copyFor(next);
    expect(copies()).toEqual([nameOfNextCopy()]);
    expect(
      readEnvironment(join(directory, 'backups', nameOfNextCopy())),
    ).toEqual(before);
  });

  it('says that nothing changed when the copy cannot be written', async () => {
    await open();
    writeFileSync(join(directory, 'backups'), 'in the way');
    await expect(copyFor(next)).rejects.toThrow(
      'The database was not changed.',
    );
  });

  it('keeps the three newest copies and never touches other files', async () => {
    await open();
    mkdirSync(join(directory, 'backups'));
    for (const name of [
      'inventory-020-to-021.sqlite',
      'inventory-021-to-022.sqlite',
      'inventory-022-to-023.sqlite',
      'mine.sqlite',
    ])
      writeFileSync(join(directory, 'backups', name), name);
    await copyFor(next);
    expect(copies()).toEqual([
      'inventory-021-to-022.sqlite',
      'inventory-022-to-023.sqlite',
      nameOfNextCopy(),
      'mine.sqlite',
    ]);
  });

  it('names the newest copy when the database is damaged', async () => {
    await open();
    await copyFor(next);
    const copy = join(directory, 'backups', nameOfNextCopy());
    const file = join(directory, 'inventory.sqlite');
    writeFileSync(file, readFileSync(file).fill(0x5a));
    await expect(open()).rejects.toThrow(`Then copy ${copy} to that name`);
  });
});
