import { Schema } from 'effect';

export class OverviewNotFoundError extends Schema.TaggedError<OverviewNotFoundError>()(
  'OverviewNotFoundError',
  {},
) {
  override get message() {
    return 'Nothing was added to this walkthrough, or it was replaced';
  }
}
