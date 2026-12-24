import { Effect } from 'effect';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import type { GitActionCommand, GitActionOutcome } from '../dtos/git-action.ts';
import type { ActionRemote } from '../dtos/git-action-snapshot.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';
import { shortBranchName } from '../../shared/parsers/refs.ts';
import { processFailure } from '../parsers/parse-process-result.ts';
import { ambiguousRewrite } from './inspect-action-remote.ts';
import { linkPushedBranch } from './link-pushed-branch.ts';
import { pushedFromHere } from './pushed-from-here.ts';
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
  const { branch } = preparation.preview;
  const ours =
    !intent.allowCreate ||
    (branch !== null &&
      (yield* pushedFromHere(process, branch, remote, intent.destinationRef)));
  const createOnly = !ours && !remote.acceptedByGit;
  const command = yield* process.execute([
    '-c',
    'push.autoSetupRemote=false',
    'push',
    '--progress',
    '--porcelain',
    '--no-follow-tags',
    '--recurse-submodules=no',
    ...(createOnly ? [`--force-with-lease=${intent.destinationRef}:`] : []),
    remote.name,
    `${sourceOid}:${intent.destinationRef}`,
  ]);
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
    const refusal = records
      .map((line) => line.split('\t'))
      .find(
        ([flag, ref]) =>
          flag === '!' && ref === `${sourceOid}:${intent.destinationRef}`,
      )?.[2];
    const copy = remote.trackingRef.slice('refs/remotes/'.length);
    const name = shortBranchName(intent.destinationRef);
    if (createOnly && refusal === '[rejected] (stale info)')
      return {
        state: 'rejected',
        reason: 'GIT_REJECTED',
        message: `\`${copy}\` already exists, and this branch was never pushed to it. If it is the right one, run \`git push -u ${remote.name} ${name}\` in a terminal. If not, rename this branch.`,
        refreshRequired: true,
      };
    const behind =
      refusal === '[rejected] (fetch first)' ||
      refusal === '[rejected] (non-fast-forward)';
    if (failure.state !== 'rejected' || !behind) return failure;
    const linked = ours && (yield* link(true));
    return {
      state: 'rejected',
      reason: 'NON_FAST_FORWARD',
      message: linked
        ? 'This branch is behind its remote. Pull before pushing.'
        : `\`${copy}\` has commits this branch does not have. Run \`git pull --no-rebase ${remote.name} ${name}\` in a terminal to bring them in, or rename this branch. Then push again.`,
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
  const unchanged = accepted[0].startsWith('=');
  if (!(createOnly && unchanged)) yield* link(false);
  return {
    state: unchanged ? 'no-change' : 'succeeded',
    result: {
      sourceOid: sourceOid,
      destinationRef: intent.destinationRef,
    },
    refreshRequired: true,
  };
});
