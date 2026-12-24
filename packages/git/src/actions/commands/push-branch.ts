import { Effect } from 'effect';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import type { GitActionCommand, GitActionOutcome } from '../dtos/git-action.ts';
import type { ActionRemote } from '../dtos/git-action-snapshot.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';
import { shortBranchName } from '../../shared/parsers/refs.ts';
import { processFailure } from '../parsers/parse-process-result.ts';
import { ambiguousRewrite } from './inspect-action-remote.ts';
import { linkPushedBranch } from './link-pushed-branch.ts';
import { readActionAncestry } from './read-action-ancestry.ts';
import { readActionCommand } from './read-action-command.ts';

export const pushBranch = Effect.fn('Git.pushBranch')(function* (
  process: GitProcessRunner,
  preparation: GitActionCommand<'push'>,
  remote: ActionRemote,
  sourceOid: string,
): Effect.fn.Return<GitActionOutcome, ActionFailure, ActionPlatform> {
  const intent = preparation.intent;
  if (!intent.allowCreate) {
    const inspectedUrl = (yield* readActionCommand(process, [
      'ls-remote',
      '--get-url',
      remote.url,
    ])).trimEnd();
    if (inspectedUrl !== remote.url) return yield* ambiguousRewrite();
    const refs = yield* readActionCommand(process, [
      'ls-remote',
      '--heads',
      remote.url,
      intent.destinationRef,
    ]);
    if (!refs.trim())
      return {
        state: 'rejected',
        reason: 'GIT_REJECTED',
        message: `\`${remote.name}\` no longer has this branch. Run \`git fetch --prune ${remote.name}\`, then push to create it again.`,
        refreshRequired: false,
      };
  }
  const command = yield* process.execute([
    '-c',
    'push.autoSetupRemote=false',
    'push',
    '--progress',
    '--porcelain',
    '--no-follow-tags',
    '--recurse-submodules=no',
    remote.name,
    `${sourceOid}:${intent.destinationRef}`,
  ]);
  const { branch, trackingOid } = preparation.preview;
  const link = (refused: boolean) =>
    intent.allowCreate && branch
      ? linkPushedBranch(
          process,
          branch,
          remote,
          intent.destinationRef,
          refused,
        )
      : Effect.succeed(!intent.allowCreate);
  const failure = processFailure(command);
  const records = command.stdout.toString('utf8').split('\n');
  if (failure) {
    const behind = records.some((line) => {
      const [flag, ref, summary] = line.split('\t');
      return (
        flag === '!' &&
        ref === `${sourceOid}:${intent.destinationRef}` &&
        (summary === '[rejected] (fetch first)' ||
          summary === '[rejected] (non-fast-forward)')
      );
    });
    if (failure.state !== 'rejected' || !behind) return failure;
    const pushedBefore =
      !intent.allowCreate ||
      (Boolean(trackingOid) &&
        (yield* readActionAncestry(process, trackingOid ?? '', sourceOid))
          .kind === 'ancestor');
    const linked = pushedBefore && (yield* link(true));
    const copy = remote.trackingRef.slice('refs/remotes/'.length);
    return {
      state: 'rejected',
      reason: 'NON_FAST_FORWARD',
      message: linked
        ? 'This branch is behind its remote. Pull before pushing.'
        : `\`${copy}\` has commits this branch does not have. Run \`git pull --no-rebase ${remote.name} ${shortBranchName(intent.destinationRef)}\` in a terminal to bring them in, or rename this branch. Then push again.`,
      refreshRequired: true,
    };
  }
  const accepted = records.filter((line) => /^[ =*]\t/.test(line));
  if (
    accepted.length !== 1 ||
    !accepted[0]?.split('\t')[1]?.endsWith(`:${intent.destinationRef}`)
  )
    return {
      state: 'indeterminate',
      reason: 'OUTCOME_UNKNOWN',
      refreshRequired: true,
    };
  yield* link(false);
  return {
    state: accepted[0].startsWith('=') ? 'no-change' : 'succeeded',
    result: {
      sourceOid: sourceOid,
      destinationRef: intent.destinationRef,
    },
    refreshRequired: true,
  };
});
