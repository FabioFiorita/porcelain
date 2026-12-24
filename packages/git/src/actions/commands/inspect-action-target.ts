import { Effect } from 'effect';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import type {
  GitActionExpectation,
  GitActionIntent,
} from '../dtos/git-action.ts';
import type { GitActionSnapshot } from '../dtos/git-action-snapshot.ts';
import { GitActionRejectedError } from '../../shared/errors/git-action-rejected-error.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';
import { whatMoved } from '../parsers/what-moved.ts';
import { checkPushTarget } from './check-push-target.ts';
import { checkStashCollisions } from './check-stash-collisions.ts';
import { inspectActionConfig } from './inspect-action-config.ts';
import { inspectActionRemote } from './inspect-action-remote.ts';
import { readActionBranch } from './read-action-branch.ts';
import { readActionCommand } from './read-action-command.ts';
import { readActionStatus } from './read-action-status.ts';
import { readOptionalActionOid } from './read-optional-action-oid.ts';
import { readStashLog } from './read-stash-log.ts';
import { rejectBusyCheckout } from './reject-busy-checkout.ts';

export const inspectActionTarget = Effect.fn('Git.inspectActionTarget')(
  function* (
    process: GitProcessRunner,
    intent: GitActionIntent,
    expected: GitActionExpectation,
  ): Effect.fn.Return<GitActionSnapshot, ActionFailure, ActionPlatform> {
    const inProgress = yield* rejectBusyCheckout(
      process,
      intent.action === 'commit',
    );
    const mergeHeadOid =
      inProgress === 'merge'
        ? yield* readOptionalActionOid(process, 'MERGE_HEAD')
        : null;
    yield* inspectActionConfig(process, intent.action);
    const headOid = yield* readOptionalActionOid(process, 'HEAD');
    const branch = yield* readActionBranch(process);
    const moved = whatMoved(
      {
        ...expected,
        branch:
          expected.branch === null ? null : `refs/heads/${expected.branch}`,
      },
      { headOid, branch, inProgress, mergeHeadOid },
    );
    if (moved)
      return yield* new GitActionRejectedError({
        reason: 'CHANGED_SINCE_LOOKED',
        detail: moved,
      });

    const pushPlan =
      intent.action === 'push'
        ? yield* checkPushTarget(process, intent, branch)
        : undefined;
    const remote =
      intent.action === 'fetch' ||
      intent.action === 'pull' ||
      intent.action === 'push'
        ? yield* inspectActionRemote(process, intent)
        : undefined;
    const trackingOid = remote
      ? yield* readOptionalActionOid(process, remote.trackingRef)
      : null;
    if (
      intent.action === 'push' &&
      !intent.allowCreate &&
      trackingOid !== expected.upstreamOid
    )
      return yield* new GitActionRejectedError({
        reason: 'CHANGED_SINCE_LOOKED',
        detail:
          'The remote branch changed after you looked at it. Check what arrived, then push again.',
      });

    const stash =
      intent.action === 'stash-apply' || intent.action === 'stash-pop';
    const changes =
      intent.action === 'pull' ||
      intent.action === 'switch' ||
      intent.action === 'stash-create' ||
      stash
        ? yield* readActionStatus(process)
        : [];
    if (intent.action === 'switch' && changes.length > 0)
      return yield* new GitActionRejectedError({
        reason: 'CHECKOUT_BUSY',
        detail: 'Commit or stash local changes before switching branches.',
      });
    if (
      intent.action === 'pull' &&
      intent.strategy === 'rebase' &&
      changes.length > 0
    )
      return yield* new GitActionRejectedError({
        reason: 'CHECKOUT_BUSY',
        detail:
          'Commit or stash local changes first. A pull that rebases needs a clean worktree.',
      });
    const stashLog = stash ? yield* readStashLog(process) : '';
    if (stash) {
      const objectType = yield* readActionCommand(process, [
        'cat-file',
        '-t',
        intent.stashOid,
      ]);
      if (objectType.trimEnd() !== 'blob')
        yield* checkStashCollisions(process, intent.stashOid);
    }
    return {
      stashLog,
      ...(remote
        ? { remote: { ...remote, acceptedByGit: pushPlan?.acceptedByGit } }
        : {}),
      preview: {
        headOid,
        branch,
        trackedChanges: changes.some((change) => change.scope !== 'untracked'),
        untrackedCount: changes.filter((change) => change.scope === 'untracked')
          .length,
        inProgress,
        mergeHeadOid,
        ...(remote ? { destination: remote.display, trackingOid } : {}),
        ...('stashOid' in intent ? { stashOid: intent.stashOid } : {}),
      },
    };
  },
);
