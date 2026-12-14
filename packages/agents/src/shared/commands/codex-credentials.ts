import { join } from 'node:path';
import { Effect, Schema, type FileSystem } from 'effect';
import { Toml } from 'effect/encoding';

export const codexCredentialArgs = Effect.fn('Agents.codexCredentialArgs')(
  function* (fs: FileSystem.FileSystem, home: string) {
    const credentialsStore = yield* fs
      .readFileString(join(home, 'config.toml'))
      .pipe(
        Effect.flatMap((text) => Effect.fromResult(Toml.parse(text))),
        Effect.flatMap(
          Schema.decodeUnknownEffect(
            Schema.Struct({
              cli_auth_credentials_store: Schema.Literals([
                'file',
                'keyring',
                'auto',
              ]),
            }),
          ),
        ),
        Effect.map((config) => config.cli_auth_credentials_store),
        Effect.catch(() => Effect.succeed(undefined)),
      );
    return credentialsStore === undefined
      ? []
      : [
          '-c',
          `cli_auth_credentials_store=${JSON.stringify(credentialsStore)}`,
        ];
  },
);
