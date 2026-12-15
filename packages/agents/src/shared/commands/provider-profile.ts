import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Effect } from 'effect';
import type { WriterProfile } from '@porcelain/walkthroughs/models';

export type ReadProfiles = () => Effect.Effect<readonly WriterProfile[]>;

export function profileEnvironment<T extends NodeJS.ProcessEnv>(
  base: T,
  profile?: WriterProfile,
) {
  if (!profile) return base;
  const env = { ...base };
  for (const key of Object.keys(env)) {
    if (
      /^(ANTHROPIC_|CLAUDE_CODE_OAUTH_TOKEN|CLAUDE_CODE_USE_|OPENAI_|CODEX_API_KEY|CODEX_ACCESS_TOKEN)/.test(
        key,
      )
    )
      delete env[key];
  }
  const directory = join(homedir(), profile.home.slice(2));
  return profile.provider === 'claude'
    ? { ...env, CLAUDE_CONFIG_DIR: directory }
    : { ...env, CODEX_HOME: directory };
}
