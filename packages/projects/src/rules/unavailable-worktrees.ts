import type { ListedWorktree } from '../models/listed-worktree.ts';

export function unavailableWorktrees(
  worktrees: readonly ListedWorktree[],
): ListedWorktree[] {
  return worktrees.map(({ headCommittedAt: _commit, ...worktree }) => ({
    ...worktree,
    available: false,
  }));
}
