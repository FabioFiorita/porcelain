import { Context, type Effect } from 'effect';
import type { WorktreeCleanupPlan } from '@porcelain/kernel/models';
import type {
  BranchArchiveTarget,
  PullRequestWorktree,
  PullRequestWorktreeTarget,
} from '../models/pull-request.ts';
import type { BranchArchiveRefusedError } from '../errors/branch-archive-refused-error.ts';
import type { PullRequestWorktreeRefusedError } from '../errors/pull-request-worktree-refused-error.ts';

export interface BranchArchiver {
  readonly execute: (
    input: BranchArchiveTarget,
  ) => Effect.Effect<WorktreeCleanupPlan, BranchArchiveRefusedError>;
}
export const BranchArchiver = Context.Service<
  '@porcelain/projects/BranchArchiver',
  BranchArchiver
>('@porcelain/projects/BranchArchiver');

export interface PullRequestWorktreeCreator {
  readonly execute: (
    input: PullRequestWorktreeTarget,
  ) => Effect.Effect<PullRequestWorktree, PullRequestWorktreeRefusedError>;
}
export const PullRequestWorktreeCreator = Context.Service<
  '@porcelain/projects/PullRequestWorktreeCreator',
  PullRequestWorktreeCreator
>('@porcelain/projects/PullRequestWorktreeCreator');
