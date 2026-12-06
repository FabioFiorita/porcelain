import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { open, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { expect, it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { join } from 'node:path';
import { openServiceLogTrimmer } from './service-log-trimmer.ts';

const fixture = Effect.gen(function* () {
  const directory =
    yield* (yield* FileSystem.FileSystem).makeTempDirectoryScoped({
      directory: temporaryRoot,
      prefix: 'porcelain-service-logs-',
    });
  const read = (name: string) =>
    Effect.promise(() => readFile(join(directory, name), 'utf8'));
  const names = Effect.promise(async () => (await readdir(directory)).sort());
  return { directory, read, names };
});

it.effect('leaves logs within the limit as they are', () =>
  Effect.gen(function* () {
    const { directory, read, names } = yield* fixture;
    yield* Effect.promise(() =>
      writeFile(join(directory, 'stdout.log'), 'listening\n'),
    );
    yield* (yield* openServiceLogTrimmer(directory, 10)).execute();
    expect(yield* names).toEqual(['stdout.log']);
    expect(yield* read('stdout.log')).toBe('listening\n');
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  'empties a full log and keeps its last whole lines, privately, as the one backup',
  () =>
    Effect.gen(function* () {
      const { directory, read, names } = yield* fixture;
      yield* Effect.promise(() =>
        writeFile(join(directory, 'stderr.log'), 'first\nsecond\nthird\n'),
      );
      yield* Effect.promise(() =>
        writeFile(join(directory, 'stderr.log.1'), 'older\n'),
      );
      yield* (yield* openServiceLogTrimmer(directory, 10)).execute();
      expect(yield* names).toEqual(['stderr.log', 'stderr.log.1']);
      expect(yield* read('stderr.log')).toBe('');
      expect(yield* read('stderr.log.1')).toBe('third\n');
      const backup = yield* Effect.promise(() =>
        stat(join(directory, 'stderr.log.1')),
      );
      expect(backup.mode & 0o777).toBe(0o600);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  'lets systemd keep appending to the same log from its start after trimming',
  () =>
    Effect.gen(function* () {
      const { directory, read } = yield* fixture;
      const handle = yield* Effect.acquireRelease(
        Effect.promise(() => open(join(directory, 'stdout.log'), 'a')),
        (file) => Effect.promise(() => file.close()),
      );
      yield* Effect.promise(() => handle.write('a long line before\n'));
      yield* (yield* openServiceLogTrimmer(directory, 10)).execute();
      yield* Effect.promise(() => handle.write('after\n'));
      expect(yield* read('stdout.log')).toBe('after\n');
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
