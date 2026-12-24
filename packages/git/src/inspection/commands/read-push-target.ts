import { Effect } from 'effect';
import type { GitLimits } from '../../shared/dtos/git-limits.ts';
import { pushTarget } from '../../shared/parsers/push-target.ts';
import type { GitBranchDetails } from '../dtos/git-status.ts';
import type { readBranchTracking } from './read-branch-tracking.ts';
import { readUpstreamOid } from './read-upstream-oid.ts';
import { runInspection } from './run-inspection.ts';

type Tracking = NonNullable<
  Effect.Success<ReturnType<typeof readBranchTracking>>
>;

export const readPushTarget = Effect.fn('Git.readPushTarget')(function* (
  checkout: string,
  branch: string,
  tracking: Tracking,
  limits: GitLimits,
) {
  const config = yield* runInspection(
    checkout,
    ['config', '--null', '--list'],
    limits,
    { maxBytes: limits.inspection.filterConfigBytes },
  );
  const { remoteName, destinationRef } = pushTarget(
    config.toString('utf8'),
    `refs/heads/${branch}`,
    tracking.matchedPushRef,
  );
  const target = { remoteName, destinationRef };
  const copy = `refs/remotes/${target.remoteName}/${target.destinationRef.replace(/^refs\/heads\//u, '')}`;
  const pushedOid =
    tracking.upstream && tracking.upstream !== copy
      ? yield* readUpstreamOid(checkout, copy, limits)
      : null;
  if (!pushedOid)
    return { ...target, ahead: null } satisfies GitBranchDetails['pushTarget'];
  const ahead = yield* runInspection(
    checkout,
    ['rev-list', '--count', `${pushedOid}..HEAD`, '--'],
    limits,
    { maxBytes: limits.inspection.upstreamOidBytes },
  );
  return {
    ...target,
    ahead: Number(ahead.toString('utf8')),
  } satisfies GitBranchDetails['pushTarget'];
});
