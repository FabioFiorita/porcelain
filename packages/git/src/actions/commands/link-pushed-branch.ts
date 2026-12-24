import { Effect } from 'effect';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';
import { parseConfigList } from '../../shared/parsers/conversion-filters.ts';
import { shortBranchName } from '../../shared/parsers/refs.ts';
import { isTurnedOff } from '../parsers/is-turned-off.ts';
import { readActionCommand } from './read-action-command.ts';

export const linkPushedBranch = Effect.fn('Git.linkPushedBranch')(
  function* (
    process: GitProcessRunner,
    branchRef: string,
    trackingRef: string,
  ): Effect.fn.Return<boolean, ActionFailure, ActionPlatform> {
    const name = shortBranchName(branchRef);
    const settings = new Map(
      parseConfigList(
        yield* readActionCommand(process, ['config', '--null', '--list']),
      ).map(({ key, value }) => [key, value]),
    );
    const choseOtherwise =
      settings.has(`branch.${name}.remote`) ||
      settings.has(`branch.${name}.merge`) ||
      settings.has(`branch.${name}.pushremote`) ||
      settings.has('remote.pushdefault') ||
      isTurnedOff(settings.get('push.autosetupremote'));
    if (choseOtherwise) return false;
    const linked = yield* process.execute([
      'branch',
      `--set-upstream-to=${trackingRef}`,
      name,
    ]);
    return linked.exitCode === 0;
  },
  (effect, process) =>
    effect.pipe(
      Effect.timeout(process.limits.followUpTimeoutMs),
      Effect.catch(() => Effect.succeed(false)),
    ),
);
