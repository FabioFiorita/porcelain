import { Schema } from 'effect';

export class OpenTargetNotFoundError extends Schema.TaggedError<OpenTargetNotFoundError>()(
  'OpenTargetNotFoundError',
  { message: Schema.String },
) {}
