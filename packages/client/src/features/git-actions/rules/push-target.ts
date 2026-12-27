import type { ReadGitStatusResponse } from '@porcelain/contracts/changes';

type StatusBranch = NonNullable<ReadGitStatusResponse['branch']>;
type PushingBranch = Pick<StatusBranch, 'name' | 'upstream' | 'ahead'> &
  Partial<Pick<StatusBranch, 'remoteName' | 'sourceRef' | 'pushTarget'>>;
type PushTarget = NonNullable<StatusBranch['pushTarget']>;

function sameNameTarget(branch: PushingBranch): PushTarget {
  const { remoteName } = branch;
  return {
    remoteName: remoteName && remoteName !== '.' ? remoteName : 'origin',
    destinationRef: `refs/heads/${branch.name}`,
    ahead: undefined,
  };
}

const isSame = (
  target: PushTarget,
  remoteName: string | undefined,
  ref: string | undefined,
) => target.remoteName === remoteName && target.destinationRef === ref;

export const pushTarget = (branch: PushingBranch) =>
  branch.pushTarget ?? sameNameTarget(branch);

const pushTargetWhenRead = (branch: PushingBranch) =>
  branch.pushTarget || branch.sourceRef ? pushTarget(branch) : undefined;

export function pushesToUpstream(branch: PushingBranch): boolean {
  if (!branch.upstream) return false;
  const target = pushTargetWhenRead(branch);
  return !target || isSame(target, branch.remoteName, branch.sourceRef);
}

export const commitsToPush = (branch: PushingBranch) =>
  pushesToUpstream(branch)
    ? branch.ahead
    : (branch.pushTarget?.ahead ?? branch.ahead);

const hasRemoteName = (remoteName: string) => /^[\w.-]+$/.test(remoteName);

export function unpushableTarget(branch: PushingBranch): string | null {
  const target = pushTargetWhenRead(branch);
  if (target && !hasRemoteName(target.remoteName))
    return 'This branch pushes to a remote that has an address and no name. Push from a terminal.';
  if (target && !target.destinationRef.startsWith('refs/heads/'))
    return `This branch pushes to ${target.destinationRef}, which is not a branch. Push from a terminal and say where.`;
  return null;
}

export function remoteCopy(remoteName: string, ref: string) {
  const name = ref.replace(/^refs\/heads\//, '');
  return hasRemoteName(remoteName)
    ? `${remoteName}/${name}`
    : `${name} on another remote`;
}

export function pushDestination(branch: PushingBranch): string | undefined {
  const target = pushTargetWhenRead(branch);
  if (target) return remoteCopy(target.remoteName, target.destinationRef);
  return branch.upstream?.endsWith(`/${branch.name}`)
    ? branch.upstream
    : undefined;
}

export function askedForTarget(branch: PushingBranch): string | undefined {
  const { remoteName, destinationRef } = sameNameTarget(branch);
  return isSame(pushTarget(branch), remoteName, destinationRef)
    ? undefined
    : pushDestination(branch);
}

const words = {
  fetch: { verb: 'Fetch', joined: 'from' },
  pull: { verb: 'Pull', joined: 'from' },
  push: { verb: 'Push', joined: 'to' },
} as const;

export function networkActionText(
  action: keyof typeof words,
  branch: PushingBranch | null | undefined,
  count?: number | null,
): string {
  const { verb, joined } = words[action];
  const counted = count ? `${verb} ${count}` : verb;
  const target = branch?.name ? pushTargetWhenRead(branch) : undefined;
  if (!branch || !target) return counted;
  const ownRef = `refs/heads/${branch.name}`;
  const oneName =
    isSame(target, branch.remoteName ?? 'origin', ownRef) &&
    (branch.sourceRef ?? ownRef) === ownRef;
  const place = action === 'push' ? pushDestination(branch) : branch.upstream;
  return oneName || !place ? counted : `${counted} ${joined} ${place}`;
}
