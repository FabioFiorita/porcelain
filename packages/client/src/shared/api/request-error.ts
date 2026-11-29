import { apiErrorSchema } from '@porcelain/contracts/shared';
import { Schema } from 'effect';

export class RequestError extends Schema.TaggedError<RequestError>()(
  'RequestError',
  {
    status: Schema.Number,
    message: Schema.String,
    code: apiErrorSchema.fields.code,
  },
) {}

export const SAVED_CONNECTION_REJECTED =
  'This computer no longer accepts the saved connections. Pair it again.';

export function isUnauthorizedRequest(error: unknown): boolean {
  return error instanceof RequestError && error.status === 401;
}
