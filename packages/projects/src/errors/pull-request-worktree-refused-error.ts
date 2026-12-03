import { Schema } from 'effect';
export class PullRequestWorktreeRefusedError extends Schema.TaggedError<PullRequestWorktreeRefusedError>()(
  'PullRequestWorktreeRefusedError',
  { message: Schema.String },
) {}
