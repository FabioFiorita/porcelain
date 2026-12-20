import { Schema } from 'effect';
import { projectIdSchema, worktreeIdSchema } from '../shared/schema.ts';
import { absolutePathSchema } from './inventory.ts';

const pullRequestLinkSchema = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(2048),
);

export const openTargetQuerySchema = Schema.Struct({
  path: Schema.optionalKey(absolutePathSchema),
  pullRequest: Schema.optionalKey(pullRequestLinkSchema),
});
export const openTargetResponseSchema = Schema.Struct({
  projectId: projectIdSchema,
  worktreeId: worktreeIdSchema,
  pullRequest: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))),
});

export type OpenTargetQuery = typeof openTargetQuerySchema.Type;
export type OpenTarget = typeof openTargetResponseSchema.Type;

export function workspaceRoute(target: OpenTarget): string {
  const worktree = `/${encodeURIComponent(target.projectId)}/${encodeURIComponent(target.worktreeId)}`;
  if (target.pullRequest === undefined) return worktree;
  const entry = `pull-request:${target.projectId}:${target.pullRequest}`;
  return `${worktree}?${new URLSearchParams({ entry }).toString()}`;
}
