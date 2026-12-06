import { Effect, FileSystem, Option, Path } from 'effect';

const NEWLINE = 0x0a;

export function cappedLogFiles(path: string) {
  return { current: path, previous: `${path}.1` };
}

export const openCappedLog = Effect.fn('openCappedLog')(function* (
  path: string,
  limitBytes: number,
) {
  const fs = yield* FileSystem.FileSystem;
  const pathApi = yield* Path.Path;
  const files = cappedLogFiles(path);
  let size: number | undefined;
  return {
    append: Effect.fn('CappedLog.append')(function* (chunk: Uint8Array) {
      const kept = chunk.subarray(Math.max(0, chunk.length - limitBytes));
      if (kept.length === 0) return;
      if (size === undefined) {
        yield* fs.makeDirectory(pathApi.dirname(path), {
          recursive: true,
          mode: 0o700,
        });
        size = yield* fs.stat(path).pipe(
          Effect.map((file) => Number(file.size)),
          Effect.orElseSucceed(() => 0),
        );
      }
      if (size > 0 && size + kept.length > limitBytes) {
        yield* fs.rename(files.current, files.previous);
        size = 0;
      }
      yield* fs
        .writeFile(path, kept, { flag: 'a', mode: 0o600 })
        .pipe(Effect.tapError(() => Effect.sync(() => (size = undefined))));
      size += kept.length;
    }),
  };
});

export const trimCappedLog = Effect.fn('trimCappedLog')(function* (
  path: string,
  limitBytes: number,
) {
  const fs = yield* FileSystem.FileSystem;
  const files = cappedLogFiles(path);
  const info = yield* fs.stat(path);
  const size = Number(info.size);
  if (info.type !== 'File' || size <= limitBytes) return;
  const tail = yield* Effect.scoped(
    Effect.gen(function* () {
      const handle = yield* fs.open(path, { flag: 'r' });
      return Option.getOrElse(
        yield* handle.readAlloc(limitBytes, {
          position: BigInt(size - limitBytes),
        }),
        () => new Uint8Array(),
      );
    }),
  );
  const lineStart = tail.indexOf(NEWLINE) + 1;
  const kept =
    lineStart > 0 && lineStart < tail.length ? tail.subarray(lineStart) : tail;
  yield* fs.writeFile(files.previous, kept, { mode: 0o600 });
  yield* fs.chmod(files.previous, 0o600);
  yield* fs.truncate(path, 0);
});
