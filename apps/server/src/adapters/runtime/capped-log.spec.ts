import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { readFile, readdir } from 'node:fs/promises';
import { expect, it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { join } from 'node:path';
import { openCappedLog } from './capped-log.ts';

const fixture = Effect.gen(function* () {
  const folder = yield* (yield* FileSystem.FileSystem).makeTempDirectoryScoped({
    directory: temporaryRoot,
    prefix: 'porcelain-capped-log-',
  });
  const directory = join(folder, 'logs');
  const read = (name: string) =>
    Effect.promise(() => readFile(join(directory, name), 'utf8'));
  const names = Effect.promise(async () => (await readdir(directory)).sort());
  const open = (limitBytes: number) =>
    openCappedLog(join(directory, 'server.log'), limitBytes);
  const write = (text: string) => new TextEncoder().encode(text);
  return { read, names, open, write };
});

it.effect('rotates a full log and keeps one previous file', () =>
  Effect.gen(function* () {
    const { read, names, open, write } = yield* fixture;
    const log = yield* open(10);
    for (const value of ['aaaaaaaa\n', 'bbbbbbbb\n', 'cccccccc\n'])
      yield* log.append(write(value));
    expect(yield* names).toEqual(['server.log', 'server.log.1']);
    expect(yield* read('server.log.1')).toBe('bbbbbbbb\n');
    expect(yield* read('server.log')).toBe('cccccccc\n');
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect('keeps only the end of a write larger than the limit', () =>
  Effect.gen(function* () {
    const { read, open, write } = yield* fixture;
    const log = yield* open(4);
    yield* log.append(write('0123456789'));
    expect(yield* read('server.log')).toBe('6789');
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect('counts what an earlier run wrote toward the limit', () =>
  Effect.gen(function* () {
    const { read, open, write } = yield* fixture;
    yield* (yield* open(10)).append(write('before\n'));
    yield* (yield* open(10)).append(write('after\n'));
    expect(yield* read('server.log.1')).toBe('before\n');
    expect(yield* read('server.log')).toBe('after\n');
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
