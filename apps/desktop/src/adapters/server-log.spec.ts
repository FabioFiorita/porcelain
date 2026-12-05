import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { expect, it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { join } from 'node:path';
import { openServerLog } from './server-log.ts';

const fixture = Effect.gen(function* () {
  const folder = yield* (yield* FileSystem.FileSystem).makeTempDirectoryScoped({
    directory: temporaryRoot,
    prefix: 'porcelain-desktop-persistence-',
  });
  return { directory: join(folder, 'logs') };
});

it.effect('keeps server writes in order in a folder it creates', () =>
  Effect.gen(function* () {
    const { directory } = yield* fixture;
    const log = yield* openServerLog(directory, 64);
    yield* log.append(Buffer.from('listening\n'));
    yield* log.append(Buffer.from('ready\n'));
    yield* log.flush();
    expect(
      yield* Effect.tryPromise(() =>
        readFile(join(directory, 'server.log'), 'utf8'),
      ),
    ).toBe('listening\nready\n');
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect('keeps writing after a filesystem failure', () =>
  Effect.gen(function* () {
    const { directory } = yield* fixture;
    yield* Effect.tryPromise(() =>
      writeFile(directory, 'a file where the folder belongs'),
    );
    const log = yield* openServerLog(directory, 64);
    yield* log.append(Buffer.from('lost\n'));
    yield* log.flush();
    yield* Effect.tryPromise(() => rm(directory));
    yield* log.append(Buffer.from('kept\n'));
    yield* log.flush();
    expect(
      yield* Effect.tryPromise(() =>
        readFile(join(directory, 'server.log'), 'utf8'),
      ),
    ).toBe('kept\n');
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  'scope closure drains queued log writes without an explicit flush',
  () =>
    Effect.gen(function* () {
      const { directory } = yield* fixture;
      yield* Effect.gen(function* () {
        const log = yield* openServerLog(directory, 64);
        yield* log.append(Buffer.from('last output\n'));
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer));
      expect(
        yield* Effect.tryPromise(() =>
          readFile(join(directory, 'server.log'), 'utf8'),
        ),
      ).toBe('last output\n');
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
