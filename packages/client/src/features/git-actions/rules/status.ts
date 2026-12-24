import type {
  ReadGitStatusResponse,
  ReadChangesResponse,
} from '@porcelain/contracts/changes';
import { sharedStashes } from './discarded.ts';
import type { GitAction } from './git-action.ts';
import {
  commitsToPush,
  networkActionText,
  pushesToUpstream,
  unpushableTarget,
} from './push-target.ts';
type Status = ReadGitStatusResponse;
type Change = ReadChangesResponse['changes'][number]['comparisons'][number];

type GitBranchStatus = Pick<
  NonNullable<Status['branch']>,
  'name' | 'upstream' | 'ahead' | 'behind'
> &
  Partial<
    Omit<
      NonNullable<Status['branch']>,
      'name' | 'upstream' | 'ahead' | 'behind'
    >
  >;
export type GitActionStatus = {
  statusToken: string;
  inProgress?: 'merge' | 'rebase' | null | undefined;
  mergeHeadOid?: string | null | undefined;
  headOid?: string | null | undefined;
  changes: readonly Change[];
  omittedChanges?: number | undefined;
  files?: readonly { path: string; fingerprint: string | null | undefined }[];
  branch?: GitBranchStatus | null | undefined;
};

export function statusFromChanges(
  changes: ReadChangesResponse,
): GitActionStatus {
  return {
    statusToken: changes.statusToken,
    inProgress: changes.inProgress,
    mergeHeadOid: changes.mergeHeadOid,
    headOid: changes.headOid,
    branch: changes.branch,
    changes: changes.changes.flatMap((entry) => entry.comparisons),
    omittedChanges: changes.omittedChanges,
    files: changes.changes.map(({ path, fingerprint }) => ({
      path,
      fingerprint,
    })),
  };
}

type ListedBranch = Pick<
  GitBranchStatus,
  'name' | 'upstream' | 'ahead' | 'behind'
>;

export function shownBranch(
  listed: ListedBranch | null | undefined,
  looked: GitBranchStatus | null | undefined,
): GitBranchStatus | null | undefined {
  if (listed === null || listed === undefined) return looked;
  if (
    looked === null ||
    looked === undefined ||
    looked.name !== listed.name ||
    looked.upstream !== listed.upstream
  )
    return listed;
  return {
    ...looked,
    name: listed.name,
    upstream: listed.upstream,
    ahead: listed.ahead,
    behind: listed.behind,
  };
}

export function branchStatus(status: GitActionStatus): GitBranchStatus | null {
  return status.branch ?? null;
}

const canPush = (branch: GitBranchStatus) =>
  commitsToPush(branch) > 0 ||
  !branch.upstream ||
  (!pushesToUpstream(branch) && branch.pushTarget?.ahead === undefined);

const LOCAL_UPSTREAM =
  'This branch follows a branch on this computer. Bring its changes in from a terminal.';

export const UNLINKED_BRANCH =
  'This branch is not linked to a remote branch yet. A push usually links it.';

const wholeListWork: Partial<Record<GitAction, string>> = {
  'stash-create': 'stash these changes',
  'stash-apply': 'apply this stash',
  'stash-pop': 'pop this stash',
};

export function unlistedCommitNote(status: GitActionStatus) {
  return status.omittedChanges
    ? `${status.omittedChanges.toLocaleString('en-US')} more changes are not listed and stay out of this commit.`
    : null;
}

function unlistedChangesBlocker(action: GitAction, status: GitActionStatus) {
  const work =
    action === 'commit' && status.inProgress === 'merge'
      ? 'commit this merge'
      : wholeListWork[action];
  return status.omittedChanges && work
    ? `Not every change is listed here, so ${work} in a terminal.`
    : null;
}

function hasConflicts(status: GitActionStatus) {
  return status.changes.some((change) => change.scope === 'unmerged');
}

export function gitActionBlocker(
  action: GitAction,
  status: GitActionStatus,
): string | null {
  const branch = branchStatus(status);
  if (status.inProgress === 'rebase')
    return 'Continue or abort the rebase in a terminal.';
  if (status.inProgress === 'merge' && action !== 'commit')
    return 'Finish or abort the merge first.';
  if (status.inProgress === 'merge' && !status.mergeHeadOid)
    return 'Finish this merge in a terminal.';
  const unlisted = unlistedChangesBlocker(action, status);
  if (unlisted) return unlisted;
  switch (action) {
    case 'switch':
      return status.changes.length
        ? 'Commit or stash local changes before switching branches.'
        : null;
    case 'commit':
      return hasConflicts(status) && status.inProgress !== 'merge'
        ? 'Resolve the conflicts before committing.'
        : null;
    case 'amend':
      if (hasConflicts(status)) return 'Resolve the conflicts before amending.';
      return status.headOid === null || status.headOid === undefined
        ? 'There is no commit to amend.'
        : null;
    case 'push':
      if (!branch) return null;
      if (branch.name === null || branch.name === undefined)
        return 'This worktree is not on a branch. Switch to one to push.';
      if (branch.behind > 0 && pushesToUpstream(branch))
        return 'Pull the upstream changes before pushing.';
      return canPush(branch)
        ? unpushableTarget(branch)
        : 'No local commits to push.';
    case 'pull':
      if (branch?.upstream === null || branch?.upstream === undefined)
        return UNLINKED_BRANCH;
      if (branch?.name === null)
        return 'This worktree is not on a branch. Switch to one to pull.';
      return branch.remoteName === '.' ? LOCAL_UPSTREAM : null;
    case 'fetch':
      return branch?.upstream === null || branch?.upstream === undefined
        ? UNLINKED_BRANCH
        : branch.remoteName === '.'
          ? LOCAL_UPSTREAM
          : null;
    case 'stash-create':
      return null;
    case 'stash-apply':
    case 'stash-pop':
      return branch?.stashes && branch.stashes.length === 0
        ? 'No stash is available.'
        : null;
    case 'discard':
      return null;
  }
}

export function gitActionReason(
  action: GitAction,
  status: GitActionStatus,
): string | null {
  const branch = branchStatus(status);
  if (status.inProgress === 'rebase')
    return 'Continue or abort the rebase in a terminal.';
  if (status.inProgress === 'merge' && action !== 'commit')
    return 'Finish or abort the merge first.';
  switch (action) {
    case 'switch':
      return null;
    case 'commit':
      return status.changes.length ? null : 'Nothing to commit.';
    case 'amend':
      return status.changes.length
        ? 'Choose which changed files to add to the last commit.'
        : 'Change the last commit message.';
    case 'push':
      return branch === null || branch === undefined
        ? 'Enter the configured remote and full branch ref.'
        : null;
    case 'pull':
    case 'fetch':
      return branch === null || branch === undefined
        ? 'Enter the configured remote and full branch ref.'
        : null;
    case 'stash-create':
      return status.changes.length === 0
        ? 'Nothing changed; the server will report no change.'
        : null;
    case 'stash-apply':
    case 'stash-pop':
      return branch?.stashes === null || branch?.stashes === undefined
        ? 'Enter a full stash object ID.'
        : null;
    case 'discard':
      return null;
  }
}

type PrimaryGitAction =
  | { kind: 'commit'; label: string }
  | { kind: 'run'; action: 'push' | 'pull'; label: string }
  | { kind: 'stash'; label: string }
  | { kind: 'hint'; label: string; hint: string };

export function suggestedCount(
  primary: PrimaryGitAction,
  status: GitActionStatus,
): number | null {
  const branch = branchStatus(status);
  if (primary.kind !== 'run' || branch === null || branch === undefined)
    return null;
  return primary.action === 'pull' ? branch.behind : commitsToPush(branch);
}

export function primaryText(
  primary: PrimaryGitAction,
  status: GitActionStatus,
): string {
  return primary.kind === 'run'
    ? networkActionText(
        primary.action,
        branchStatus(status),
        suggestedCount(primary, status),
      )
    : primary.label;
}

export function primaryGitAction(status: GitActionStatus): PrimaryGitAction {
  if (
    status.inProgress === 'rebase' ||
    (status.inProgress === 'merge' && !status.mergeHeadOid)
  )
    return {
      kind: 'hint',
      label: 'Git recovery',
      hint: 'Finish or abort this operation in a terminal.',
    };
  if (status.inProgress === 'merge' || status.changes.length > 0)
    return { kind: 'commit', label: 'Commit' };

  const branch = branchStatus(status);
  if (branch === null || branch === undefined)
    return {
      kind: 'hint',
      label: 'Commit',
      hint: 'Nothing to commit. Choose a Git action to continue.',
    };
  if (branch.name === null || branch.name === undefined)
    return {
      kind: 'hint',
      label: 'Commit',
      hint: 'This worktree is not on a branch. Switch to one to push.',
    };
  const push = commitsToPush(branch) > 0;
  const followsLocal = branch.behind > 0 && branch.remoteName === '.';
  if (
    branch.behind > 0 &&
    !followsLocal &&
    !(push && !pushesToUpstream(branch))
  )
    return {
      kind: 'run',
      action: 'pull',
      label: networkActionText('pull', branch),
    };
  if (push)
    return {
      kind: 'run',
      action: 'push',
      label: networkActionText('push', branch),
    };
  if (sharedStashes(branch.stashes).length > 0)
    return { kind: 'stash', label: 'Apply stash' };
  return {
    kind: 'hint',
    label: 'Commit',
    hint: followsLocal
      ? LOCAL_UPSTREAM
      : branch.upstream
        ? 'Nothing to commit, pull or push.'
        : 'Nothing to commit. This branch is not linked to a remote yet. Push it from Git actions.',
  };
}
