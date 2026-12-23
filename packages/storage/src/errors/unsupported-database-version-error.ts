import { Schema } from 'effect';

export class UnsupportedDatabaseVersionError extends Schema.TaggedError<UnsupportedDatabaseVersionError>()(
  'UnsupportedDatabaseVersionError',
  { version: Schema.Unknown },
) {
  override get message() {
    return 'This Porcelain cannot read the saved data because a different version wrote it. Update Porcelain, then start it again.';
  }
}
