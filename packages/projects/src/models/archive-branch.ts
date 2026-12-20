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
