import { Effect } from 'effect';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import type { ActionRemote } from '../dtos/git-action-snapshot.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';
import { parseConfigList } from '../../shared/parsers/conversion-filters.ts';
import { shortBranchName } from '../../shared/parsers/refs.ts';
import { isTurnedOff } from '../parsers/is-turned-off.ts';
import { readActionCommand } from './read-action-command.ts';

export const linkPushedBranch = Effect.fn('Git.linkPushedBranch')(
  function* (
    process: GitProcessRunner,
    branchRef: string,
    remote: ActionRemote,
    destinationRef: string,
    refused: boolean,
  ): Effect.fn.Return<boolean, ActionFailure, ActionPlatform> {
    const name = shortBranchName(branchRef);
    const settings = new Map(
      parseConfigList(
        yield* readActionCommand(process, ['config', '--null', '--list']),
      ).map(({ key, value }) => [key, value]),
    );
    const followedRemote = settings.get(`branch.${name}.remote`);
    const followedRef = settings.get(`branch.${name}.merge`);
    if (followedRemote === remote.name && followedRef === destinationRef)
      return true;
    const mayReplaceLink =
      !refused &&
      followedRemote === remote.name &&
      followedRef?.startsWith('refs/heads/') === true &&
      (settings.get('push.default') ?? 'simple') === 'simple' &&
      !settings.has(`remote.${remote.name}.push`);
    const follows = followedRemote !== undefined || followedRef !== undefined;
    const choseOtherwise =
      (follows && !mayReplaceLink) ||
      settings.has(`branch.${name}.pushremote`) ||
      settings.has('remote.pushdefault') ||
      isTurnedOff(settings.get('push.autosetupremote'));
    if (choseOtherwise) return false;
    const linked = yield* process.execute([
      'branch',
      `--set-upstream-to=${remote.trackingRef}`,
      name,
    ]);
    if (linked.exitCode === 0) return true;
    for (const [key, value] of [
      ['remote', remote.name],
      ['merge', destinationRef],
    ])
      yield* readActionCommand(process, [
        'config',
        `branch.${name}.${key}`,
        `${value}`,
      ]);
    return false;
  },
  (effect, process) =>
    effect.pipe(
      Effect.timeout(process.limits.followUpTimeoutMs),
      Effect.catch(() => Effect.succeed(false)),
    ),
);
