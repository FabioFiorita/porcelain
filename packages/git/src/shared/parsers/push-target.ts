import type { GitPushTarget } from '../dtos/push-target.ts';
import { parseConfigList } from './conversion-filters.ts';
import { shortBranchName } from './refs.ts';

export const MATCHED_PUSH_REF = '%(push:remoteref)';

const REMOTE_NAME = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/u;

export const isRemoteName = (name: string) => REMOTE_NAME.test(name);

export function pushTarget(
  config: string,
  branchRef: string,
  matchedRef: string,
): GitPushTarget {
  const entries = parseConfigList(config);
  const settings = new Map(entries.map(({ key, value }) => [key, value]));
  const branch = `branch.${shortBranchName(branchRef)}`;
  const upstreamRemote = settings.get(`${branch}.remote`);
  const remote =
    settings.get(`${branch}.pushremote`) ||
    settings.get('remote.pushdefault') ||
    (upstreamRemote && upstreamRemote !== '.' ? upstreamRemote : 'origin');
  const remoteName = isRemoteName(remote) ? remote : 'another remote';
  const refspecs = entries
    .filter(({ key }) => key === `remote.${remote}.push`)
    .map(({ value }) => value.replace(/^\+/u, ''));
  if (refspecs.length > 0)
    return {
      remoteName,
      destinationRef:
        namedDestination(refspecs, branchRef) ||
        fullRef(matchedRef) ||
        branchRef,
    };
  const asksForUpstream =
    ['upstream', 'tracking'].includes(settings.get('push.default') ?? '') &&
    remote === upstreamRemote;
  return {
    remoteName,
    destinationRef:
      (asksForUpstream && settings.get(`${branch}.merge`)) || branchRef,
  };
}

function namedDestination(refspecs: readonly string[], branchRef: string) {
  const name = shortBranchName(branchRef);
  const sources = new Set(['HEAD', '@', name, `heads/${name}`, branchRef]);
  return fullRef(
    refspecs
      .map((refspec) => refspec.split(':'))
      .find(([source = '']) => sources.has(source))?.[1] ?? '',
  );
}

function fullRef(ref: string) {
  if (!ref || ref.startsWith('refs/')) return ref;
  return `refs/heads/${ref.replace(/^heads\//u, '')}`;
}
