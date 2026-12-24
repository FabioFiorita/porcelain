import type { GitPushPlan } from '../dtos/push-target.ts';
import { parseConfigList } from './conversion-filters.ts';
import { shortBranchName } from './refs.ts';

export const MATCHED_PUSH_REF = '%(push:remoteref)';

const REMOTE_NAME = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/u;

export const isRemoteName = (name: string) => REMOTE_NAME.test(name);

export function pushTarget(
  config: string,
  branchRef: string,
  matchedRef: string,
): GitPushPlan {
  const entries = parseConfigList(config);
  const settings = new Map(entries.map(({ key, value }) => [key, value]));
  const branch = `branch.${shortBranchName(branchRef)}`;
  const upstreamRemote = settings.get(`${branch}.remote`);
  const merge = settings.get(`${branch}.merge`);
  const fetchRemote =
    upstreamRemote && upstreamRemote !== '.'
      ? upstreamRemote
      : defaultRemote(entries);
  const remote =
    settings.get(`${branch}.pushremote`) ||
    settings.get('remote.pushdefault') ||
    fetchRemote;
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
      acceptedByGit: true,
    };
  const mode = settings.get('push.default') ?? 'simple';
  const byName = mode === 'current' || mode === 'matching';
  const followsUpstream =
    merge !== undefined &&
    remote === upstreamRemote &&
    (mode === 'upstream' ||
      mode === 'tracking' ||
      (!byName && !merge.startsWith('refs/heads/')));
  return {
    remoteName,
    destinationRef: followsUpstream ? merge : branchRef,
    acceptedByGit:
      byName ||
      followsUpstream ||
      remote !== fetchRemote ||
      (merge === undefined && isTurnedOn(settings.get('push.autosetupremote'))),
  };
}

const isTurnedOn = (setting = '') =>
  ['true', 'yes', 'on', '1'].includes(setting.toLowerCase());

function defaultRemote(entries: ReturnType<typeof parseConfigList>) {
  const names = new Set(
    entries.flatMap(({ key }) => /^remote\.(.+)\.url$/u.exec(key)?.[1] ?? []),
  );
  const [only = 'origin'] = names;
  return names.size === 1 ? only : 'origin';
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
