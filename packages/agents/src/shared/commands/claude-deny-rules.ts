import { homedir } from 'node:os';
import { join } from 'node:path';
import { Effect, Schema, type FileSystem } from 'effect';

const settingsSchema = Schema.fromJsonString(
  Schema.Struct({
    permissions: Schema.Struct({ deny: Schema.Array(Schema.String) }),
  }),
);

const inRealHome = (rule: string) => rule.replace('(~/', `(/${homedir()}/`);

export const claudeDenyRules = Effect.fn('Agents.claudeDenyRules')(function* (
  fs: FileSystem.FileSystem,
  folders: readonly string[],
) {
  const rules = yield* Effect.forEach(
    folders.flatMap((folder) => [
      join(folder, 'settings.json'),
      join(folder, 'settings.local.json'),
    ]),
    (path) =>
      fs.readFileString(path).pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(settingsSchema)),
        Effect.map(({ permissions }) => permissions.deny.map(inRealHome)),
        Effect.orElseSucceed(() => []),
      ),
  );
  return [...new Set(rules.flat())];
});
