import type { ListedWorktree } from '../models/worktree.ts';

export function unavailableWorktrees(
  worktrees: readonly ListedWorktree[],
): ListedWorktree[] {
  return worktrees.map(({ headCommittedAt: _commit, ...worktree }) => ({
    ...worktree,
    available: false,
  }));
}
