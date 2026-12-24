import { Schema } from 'effect';

export const notifiedWalkthroughSchema = Schema.Struct({
  environmentId: Schema.String,
  projectId: Schema.String,
  worktreeId: Schema.String,
});
export type NotifiedWalkthrough = typeof notifiedWalkthroughSchema.Type;
