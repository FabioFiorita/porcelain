import { Schema } from 'effect';

export class ConnectionError extends Schema.TaggedError<ConnectionError>()(
  'ConnectionError',
  {
    message: Schema.String,
    cause: Schema.optionalKey(Schema.Unknown),
    sent: Schema.optional(Schema.Literal(false)),
  },
) {}

export const unansweredError = () =>
  new ConnectionError({
    message: 'Porcelain did not answer in time. Try again.',
  });
