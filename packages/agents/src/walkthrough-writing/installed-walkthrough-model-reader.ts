import type { ReadProfiles } from '../shared/commands/provider-profile.ts';
import { ConfigProvider } from 'effect';
import { Effect, Layer, FileSystem, Path } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { WalkthroughModelReader } from '@porcelain/walkthroughs/ports';
import type { AgentLimits } from '../commit-planning/dtos/agent-limits.ts';
import {
  fallbackClaudeModels,
  readClaudeModels,
} from '../shared/commands/claude-models.ts';
import { installedModels } from '../shared/commands/installed-models.ts';
export const installedWalkthroughModelReaderLayer = (
  limits: AgentLimits,
  profiles: ReadProfiles = () => Effect.succeed([]),
) =>
  Layer.effect(
    WalkthroughModelReader,
    Effect.gen(function* () {
      const config = yield* ConfigProvider.ConfigProvider;
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
      const lists = new Map<string, ReturnType<typeof readClaudeModels>>();
      const listClaude = (command: string, env: NodeJS.ProcessEnv) =>
        Effect.gen(function* () {
          const real = yield* fs.realPath(command);
          const key = [command, real, env.CLAUDE_CONFIG_DIR].join('\n');
          const list =
            lists.get(key) ??
            (yield* Effect.cachedWithTTL(
              readClaudeModels(command, env, limits),
              '10 minutes',
            ));
          lists.set(key, list);
          return yield* list.pipe(
            Effect.tapError(() => Effect.sync(() => lists.delete(key))),
          );
        }).pipe(
          Effect.orElseSucceed(() => fallbackClaudeModels),
          Effect.provideService(
            ChildProcessSpawner.ChildProcessSpawner,
            spawner,
          ),
        );
      return {
        read: Effect.fn('WalkthroughModelReader.read')(function* (
          profileId?: string,
        ) {
          const named = (yield* profiles()).filter(
            (entry) => profileId === undefined || entry.id === profileId,
          );
          return yield* Effect.all(
            [
              ...(profileId === undefined
                ? [
                    installedModels(
                      'claude',
                      limits,
                      true,
                      undefined,
                      listClaude,
                    ),
                    installedModels('codex', limits, true),
                  ]
                : []),
              ...named.map((profile) =>
                installedModels(
                  profile.provider,
                  limits,
                  true,
                  profile,
                  listClaude,
                ).pipe(
                  Effect.map((models) =>
                    models.map((model) => ({
                      ...model,
                      profile: profile.id,
                      profileName: profile.name,
                    })),
                  ),
                ),
              ),
            ],
            { concurrency: 2 },
          ).pipe(
            Effect.provideService(ConfigProvider.ConfigProvider, config),
            Effect.map((models) =>
              models.flat().filter((model) => model.efforts.length > 0),
            ),
            Effect.provideService(FileSystem.FileSystem, fs),
            Effect.provideService(Path.Path, path),
            Effect.provideService(
              ChildProcessSpawner.ChildProcessSpawner,
              spawner,
            ),
          );
        }),
      };
    }),
  );
