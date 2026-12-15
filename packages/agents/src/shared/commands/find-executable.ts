import { homedir } from 'node:os';
import { constants } from 'node:fs';
import { access } from 'node:fs/promises';
import { delimiter } from 'node:path';
import { Config, Effect, FileSystem, Option, Path } from 'effect';

export const findExecutable = Effect.fn('Provider.findExecutable')(function* (
  name: string,
  executable?: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const fixture = yield* Config.option(
    Config.String('PORCELAIN_CODING_TOOL_DIRECTORY'),
  ).pipe(Effect.orElseSucceed(() => Option.some('none')));
  if (Option.isSome(fixture) && !path.isAbsolute(fixture.value))
    return undefined;
  const search = yield* Config.String('PATH').pipe(
    Config.withDefault(''),
    Effect.orElseSucceed(() => ''),
  );
  const directories = Option.isSome(fixture)
    ? [fixture.value]
    : search.split(delimiter).filter(Boolean);
  const explicit = executable?.startsWith('~/')
    ? path.join(homedir(), executable.slice(2))
    : executable;
  const file = explicit ? path.basename(explicit) : name;
  if (
    explicit &&
    (!path.isAbsolute(explicit) ||
      (file !== name &&
        !(file.startsWith(name + '-') && /^[a-zA-Z0-9_-]+$/.test(file))))
  )
    return undefined;
  for (const directory of directories) {
    const candidate = path.join(directory, file);
    if (explicit && candidate !== explicit) continue;
    const usable = yield* Effect.gen(function* () {
      yield* Effect.tryPromise(() => access(candidate, constants.X_OK));
      return (yield* fs.stat(candidate)).type === 'File';
    }).pipe(Effect.orElseSucceed(() => false));
    if (usable) return candidate;
  }
  return undefined;
});
