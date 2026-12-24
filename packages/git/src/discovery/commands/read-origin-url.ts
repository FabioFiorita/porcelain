import { Effect } from 'effect';
import { runCommand } from '@porcelain/process';
import type { GitLimits } from '../../shared/dtos/git-limits.ts';
import { gitRead } from '../../shared/commands/run-git.ts';

const remoteExitCodes = { noSuchRemote: 2 };

const SSH_ALIAS_TIMEOUT_MS = 5_000;
const SSH_CONFIG_BYTES = 256 * 1024;
const GITHUB_SSH_HOSTS = new Set(['github.com', 'ssh.github.com']);
const SSH_LOGIN = /^(?:[^-@/:\s][^@/:\s]*@)?[a-z0-9][a-z0-9._-]*$/i;

function sshRemote(url: string) {
  const [, login, path] =
    /^ssh:\/\/([^/:]+)(?::\d+)?\/(.+)$/i.exec(url) ??
    /^([^/:]+):(?!\/\/)(.+)$/.exec(url) ??
    [];
  return login !== undefined && path !== undefined && SSH_LOGIN.test(login)
    ? { login, path }
    : undefined;
}

const throughSshAlias = Effect.fn('Git.throughSshAlias')(function* (
  url: string,
  limits: GitLimits,
) {
  const remote = sshRemote(url);
  if (!remote) return url;
  const written = remote.login.split('@').at(-1)?.toLowerCase();
  if (written === 'github.com') return url;
  const config = yield* runCommand({
    command: 'ssh',
    args: ['-G', remote.login],
    maxBytes: SSH_CONFIG_BYTES,
    timeoutMs: SSH_ALIAS_TIMEOUT_MS,
    processGroup: limits.processGroup,
  }).pipe(Effect.option);
  if (config._tag === 'None' || config.value.exitCode !== 0) return url;
  const host = /^hostname (\S+)$/im
    .exec(config.value.stdout.toString('utf8'))?.[1]
    ?.toLowerCase();
  return host !== undefined && GITHUB_SSH_HOSTS.has(host)
    ? `git@github.com:${remote.path.replace(/^\/+/, '')}`
    : url;
});

export const readOriginUrl = Effect.fn('Git.readOriginUrl')(function* (
  checkout: string,
  limits: GitLimits,
) {
  const output = yield* gitRead(
    checkout,
    ['remote', 'get-url', 'origin'],
    limits,
  ).pipe(
    Effect.catchIf(
      (failure) =>
        failure._tag === 'GitCommandError' &&
        failure.exitCode === remoteExitCodes.noSuchRemote,
      () => Effect.succeed(undefined),
    ),
  );
  const url = output?.toString('utf8').trim();
  return url ? yield* throughSshAlias(url, limits) : undefined;
});
