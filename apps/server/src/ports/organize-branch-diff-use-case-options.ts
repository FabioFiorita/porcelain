import { Context } from 'effect';
export type OrganizeBranchDiffUseCaseOptions = { deadlineMs: number };
export const OrganizeBranchDiffUseCaseOptions = Context.Service<
  '@porcelain/server/OrganizeBranchDiffUseCaseOptions',
  OrganizeBranchDiffUseCaseOptions
>('@porcelain/server/OrganizeBranchDiffUseCaseOptions');
