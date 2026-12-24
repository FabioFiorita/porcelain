import { shortBranchName } from '../../shared/parsers/refs.ts';

type Checkout = {
  headOid: string | null;
  branch: string | null;
  inProgress: 'merge' | 'rebase' | null;
  mergeHeadOid: string | null;
};

export function whatMoved(
  looked: Checkout,
  current: Checkout,
): string | undefined {
  if (current.inProgress !== looked.inProgress)
    return current.inProgress
      ? `A ${current.inProgress} started after you looked at this worktree.`
      : `The ${looked.inProgress} you looked at has ended.`;
  if (current.mergeHeadOid !== looked.mergeHeadOid)
    return 'A different merge is in progress now.';
  if (current.branch !== looked.branch)
    return current.branch
      ? `This worktree switched to \`${shortBranchName(current.branch)}\` after you looked at it.`
      : 'This worktree is no longer on a branch.';
  if (current.headOid !== looked.headOid)
    return 'The last commit changed after you looked at this worktree.';
  return undefined;
}
