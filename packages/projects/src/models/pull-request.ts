import { Schema } from 'effect';
import {
  worktreeCleanupPlanSchema,
  type WorktreeCleanupRequest,
} from '@porcelain/kernel/models';

export const archivePullRequestResponseSchema = Schema.Struct({
  archived: Schema.Boolean,
  plan: worktreeCleanupPlanSchema,
});
export type ArchivePullRequestResponse =
  typeof archivePullRequestResponseSchema.Type;
export type BranchArchiveTarget = WorktreeCleanupRequest & {
  commonDirectory: string;
  repositoryIdentity: string;
  worktreePath?: string | undefined;
  branch: string;
  mergedHead?: string | undefined;
  pullRequestHead: { repository: string | undefined; oid: string };
};

export const openPullRequestWorktreeResponseSchema = Schema.Struct({
  worktreeId: Schema.String,
  created: Schema.Boolean,
});
export type OpenPullRequestWorktreeResponse =
  typeof openPullRequestWorktreeResponseSchema.Type;
export type PullRequestWorktreeTarget = {
  commonDirectory: string;
  repositoryIdentity: string;
  branch: string;
  baseBranch: string;
};
export type PullRequestWorktree = { path: string; created: boolean };
