import { Effect } from 'effect';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import type { GitActionIntent } from '../dtos/git-action.ts';
import type { GitPushPlan } from '../../shared/dtos/push-target.ts';
import { GitActionRejectedError } from '../../shared/errors/git-action-rejected-error.ts';
import {
  MATCHED_PUSH_REF,
  pushTarget,
} from '../../shared/parsers/push-target.ts';
import { shortBranchName } from '../../shared/parsers/refs.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';
import { readActionCommand } from './read-action-command.ts';

export const checkPushTarget = Effect.fn('Git.checkPushTarget')(function* (
  process: GitProcessRunner,
  intent: Extract<GitActionIntent, { action: 'push' }>,
  branchRef: string | null,
): Effect.fn.Return<GitPushPlan, ActionFailure, ActionPlatform> {
  if (!branchRef)
    return yield* new GitActionRejectedError({
      reason: 'CHANGED_SINCE_LOOKED',
      detail: 'This worktree is not on a branch. Switch to one to push.',
    });
  const config = yield* readActionCommand(process, [
    'config',
    '--null',
    '--list',
  ]);
  const matched = yield* readActionCommand(process, [
    'for-each-ref',
    `--format=${MATCHED_PUSH_REF}`,
    branchRef,
  ]);
  const target = pushTarget(config, branchRef, matched.trimEnd());
  if (
    target.remoteName === intent.remoteName &&
    target.destinationRef === intent.destinationRef
  )
    return target;
  return yield* new GitActionRejectedError({
    reason: 'CHANGED_SINCE_LOOKED',
    detail: `Porcelain pushes \`${shortBranchName(branchRef)}\` to \`${target.remoteName}/${shortBranchName(target.destinationRef)}\`, not to \`${intent.remoteName}/${shortBranchName(intent.destinationRef)}\`. Reload or update Porcelain, then push again.`,
  });
});
