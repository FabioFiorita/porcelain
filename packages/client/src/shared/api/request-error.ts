import { apiErrorSchema } from '@porcelain/contracts/shared';
import { Schema } from 'effect';

export class RequestError extends Schema.TaggedError<RequestError>()(
  'RequestError',
  {
    status: Schema.Number,
    message: Schema.String,
    code: apiErrorSchema.fields.code,
    refusedConnection: Schema.optional(Schema.String),
  },
) {}

export const SAVED_CONNECTION_REJECTED =
  'This computer no longer accepts the saved connections. Pair it again.';

export function savedConnectionRefused(
  refused: string,
  fallback: string | undefined,
): RequestError {
  return new RequestError({
    status: 401,
    message: fallback
      ? `This computer refused the saved ${refused} connection, but ${fallback} still answers. Try again.`
      : `This computer refused the saved ${refused} connection. Pair it again.`,
    refusedConnection: refused,
  });
}

export function isUnauthorizedRequest(error: unknown): error is RequestError {
  return error instanceof RequestError && error.status === 401;
}
