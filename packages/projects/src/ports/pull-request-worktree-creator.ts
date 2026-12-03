import { Context, type Effect } from 'effect';
import type {
  PullRequestWorktree,
  PullRequestWorktreeTarget,
} from '../models/pull-request-worktree.ts';
import type { PullRequestWorktreeRefusedError } from '../errors/pull-request-worktree-refused-error.ts';
export interface PullRequestWorktreeCreator {
  readonly execute: (
    input: PullRequestWorktreeTarget,
  ) => Effect.Effect<PullRequestWorktree, PullRequestWorktreeRefusedError>;
}
export const PullRequestWorktreeCreator = Context.Service<
  '@porcelain/projects/PullRequestWorktreeCreator',
  PullRequestWorktreeCreator
>('@porcelain/projects/PullRequestWorktreeCreator');
