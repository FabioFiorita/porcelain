import { Schema } from 'effect';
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
