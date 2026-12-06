import { Effect, FileSystem, Option } from 'effect';

export const copyIndex = Effect.fn('Git.copyIndex')(function* (
  source: string,
  target: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const info = yield* fs.stat(source).pipe(
    Effect.map(Option.some),
    Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeedNone),
  );
  if (Option.isNone(info)) return false;
  yield* fs.copyFile(source, target);
  const second = Option.match(info.value.mtime, {
    onNone: () => 0,
    onSome: (mtime) => Math.floor(mtime.getTime() / 1000),
  });
  yield* fs.utimes(target, second, second);
  return true;
});
