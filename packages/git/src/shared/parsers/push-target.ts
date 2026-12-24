import type { GitPushTarget } from '../dtos/push-target.ts';
import { parseConfigList } from './conversion-filters.ts';
import { shortBranchName } from './refs.ts';

export const MATCHED_PUSH_REF = '%(push:remoteref)';

export function pushTarget(
  config: string,
  branchRef: string,
  matchedRef: string,
): GitPushTarget {
  const entries = parseConfigList(config);
  const settings = new Map(entries.map(({ key, value }) => [key, value]));
  const branch = `branch.${shortBranchName(branchRef)}`;
  const upstreamRemote = settings.get(`${branch}.remote`);
  const remoteName =
    settings.get(`${branch}.pushremote`) ||
    settings.get('remote.pushdefault') ||
    (upstreamRemote && upstreamRemote !== '.' ? upstreamRemote : 'origin');
  const refspecs = entries
    .filter(({ key }) => key === `remote.${remoteName}.push`)
    .map(({ value }) => value.replace(/^\+/u, ''));
  if (refspecs.length > 0)
    return {
      remoteName,
      destinationRef: matchedRef || headDestination(refspecs) || branchRef,
    };
  const asksForUpstream =
    ['upstream', 'tracking'].includes(settings.get('push.default') ?? '') &&
    remoteName === upstreamRemote;
  return {
    remoteName,
    destinationRef:
      (asksForUpstream && settings.get(`${branch}.merge`)) || branchRef,
  };
}

function headDestination(refspecs: readonly string[]): string | undefined {
  const destination = refspecs
    .find((refspec) => refspec.startsWith('HEAD:'))
    ?.slice('HEAD:'.length);
  if (!destination) return undefined;
  return destination.startsWith('refs/')
    ? destination
    : `refs/heads/${destination}`;
}
