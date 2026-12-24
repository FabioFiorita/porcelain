import type { ReadGitStatusResponse } from '@porcelain/contracts/changes';
import type { ActionInput, Receipt } from './git-action.ts';
import { doneNotice } from './done-notice.ts';
import { receiptFailed, receiptWords, type GitNotice } from './feedback.ts';
import { sharedStashes } from './discarded.ts';
import {
  commitsToPush,
  pushDestination,
  pushTarget,
  pushesToUpstream,
} from './push-target.ts';
import {
  UNLINKED_BRANCH,
  branchStatus,
  type GitActionStatus,
  type primaryGitAction,
} from './status.ts';

export type NetworkAction = 'fetch' | 'pull' | 'push';
export type NetworkInput = Extract<ActionInput, { action: NetworkAction }>;
type LookedBranch = ReadGitStatusResponse['branch'];

export function isNetworkAction(action: string): action is NetworkAction {
  return action === 'fetch' || action === 'pull' || action === 'push';
}

export const isNetworkInput = (input: ActionInput): input is NetworkInput =>
  isNetworkAction(input.action);

type BranchTarget =
  | { name?: string | null | undefined; upstream?: string | null | undefined }
  | null
  | undefined;

export function networkTarget<Looked extends { branch?: BranchTarget }>(
  looked: Looked | undefined,
  displayedBranch: BranchTarget,
  freshlyRead: boolean,
): { ready: true; looked: Looked } | { ready: false; reason: string } {
  if (!looked)
    return {
      ready: false,
      reason: 'The branch target is still loading. Try again.',
    };
  if (
    freshlyRead &&
    (looked.branch?.name !== displayedBranch?.name ||
      looked.branch?.upstream !== displayedBranch?.upstream)
  )
    return {
      ready: false,
      reason: 'The branch target changed. Review it and try again.',
    };
  return { ready: true, looked };
}

export function networkInput(
  action: NetworkAction,
  branch: LookedBranch,
  strategy: 'merge' | 'rebase',
): NetworkInput {
  if (!branch?.name)
    throw new Error('Check out a branch before using the remote.');
  if (action === 'fetch' || action === 'pull') {
    if (!branch?.upstream || !branch.remoteName || !branch.sourceRef)
      throw new Error(UNLINKED_BRANCH);
    const remotePrefix = `${branch.remoteName}/`;
    if (
      !branch.upstream.startsWith(remotePrefix) ||
      branch.sourceRef !==
        `refs/heads/${branch.upstream.slice(remotePrefix.length)}`
    )
      throw new Error(
        'The configured upstream changed. Review it and try again.',
      );
    if (action === 'fetch')
      return {
        action,
        remoteName: branch.remoteName,
        sourceRef: branch.sourceRef,
      };
    return {
      action,
      remoteName: branch.remoteName,
      sourceRef: branch.sourceRef,
      strategy,
    };
  }
  const { remoteName, destinationRef } = pushTarget(branch);
  return {
    action,
    remoteName,
    destinationRef,
    allowCreate: !pushesToUpstream(branch),
  };
}

export const networkTitle = (action: NetworkAction) =>
  action === 'fetch' ? 'Fetch' : action === 'pull' ? 'Pull' : 'Push';

export function networkNotice(
  input: NetworkInput,
  receipt: Receipt,
  branch?: GitActionStatus['branch'],
): GitNotice {
  if (!receiptFailed(receipt)) return doneNotice(input, receipt.state, branch);
  const label = networkTitle(input.action);
  const title =
    receipt.state === 'interrupted'
      ? `${label} outcome not confirmed`
      : receipt.state === 'conflicted'
        ? `${label} needs conflict resolution`
        : receipt.state === 'rejected'
          ? receipt.reason === 'GIT_REJECTED'
            ? `${label} failed`
            : `${label} did not run`
          : `${label} in progress`;
  return {
    title,
    description: receiptWords(receipt),
    type: receipt.state === 'running' ? 'info' : 'error',
  };
}

export const networkLabel = (action: NetworkAction) =>
  action === 'fetch' ? 'Fetching' : action === 'pull' ? 'Pulling' : 'Pushing';

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? '' : 's'}`;

export function primaryTooltip(
  primary: ReturnType<typeof primaryGitAction>,
  status: GitActionStatus,
) {
  if (primary.kind === 'hint') return primary.hint;
  if (primary.kind === 'commit')
    return `Commit ${plural(status.changes.length, 'changed file')}`;
  const branch = branchStatus(status);
  if (primary.kind === 'stash') {
    const latest = sharedStashes(branch?.stashes)[0]?.message;
    return latest ? `Apply the stash “${latest}”` : 'Apply the latest stash';
  }
  if (primary.action === 'pull')
    return `Pull from ${branch?.upstream ?? 'the configured remote'}`;
  const count = plural(branch ? commitsToPush(branch) : 0, 'commit');
  return `Push ${count} to ${(branch && pushDestination(branch)) ?? 'the configured remote'}`;
}
