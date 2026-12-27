import { Effect } from 'effect';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import type { GitActionCommand, GitActionOutcome } from '../dtos/git-action.ts';
import type { ActionRemote } from '../dtos/git-action-snapshot.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';
import { shortBranchName } from '../../shared/parsers/refs.ts';
import { processFailure } from '../parsers/parse-process-result.ts';
import { ambiguousRewrite } from './inspect-action-remote.ts';
import { linkPushedBranch } from './link-pushed-branch.ts';
import { pushedFromHere, readTakenName } from './pushed-from-here.ts';
import { readActionCommand } from './read-action-command.ts';

const ALREADY_EXISTS = '[rejected] (stale info)';

const readRefusal = ({ stdout }: { stdout: Buffer }, refspec: string) =>
  stdout
    .toString('utf8')
    .split('\n')
    .map((line) => line.split('\t'))
    .find(([flag, ref]) => flag === '!' && ref === refspec)?.[2];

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
  const refspec = `${sourceOid}:${intent.destinationRef}`;
  const push = (createOnly: boolean) =>
    process.execute([
      '-c',
      'push.autoSetupRemote=false',
      'push',
      '--progress',
      '--porcelain',
      '--no-follow-tags',
      '--recurse-submodules=no',
      ...(createOnly ? [`--force-with-lease=${intent.destinationRef}:`] : []),
      remote.name,
      refspec,
    ]);
  let createOnly = !ours && !remote.acceptedByGit;
  let command = yield* push(createOnly);
  const taken =
    createOnly &&
    branch !== null &&
    readRefusal(command, refspec) === ALREADY_EXISTS
      ? yield* readTakenName(
          process,
          branch,
          remote,
          intent.destinationRef,
          sourceOid,
        )
      : null;
  if (taken === 'made here') {
    createOnly = false;
    command = yield* push(createOnly);
  }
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
    const refusal = readRefusal(command, refspec);
    const copy = remote.trackingRef.slice('refs/remotes/'.length);
    const name = shortBranchName(intent.destinationRef);
    if (createOnly && refusal === ALREADY_EXISTS)
      return {
        state: 'rejected',
        reason: 'GIT_REJECTED',
        message:
          taken === 'has other commits'
            ? `\`${copy}\` has commits this branch does not have. If it is the right one, run \`git pull --no-rebase ${remote.name} ${name}\` and then \`git push -u ${remote.name} ${name}\` in a terminal. If not, rename this branch.`
            : `\`${copy}\` already exists, and nothing here shows that this branch was pushed to it. If it is the right one, run \`git push -u ${remote.name} ${name}\` in a terminal. If not, rename this branch.`,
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
