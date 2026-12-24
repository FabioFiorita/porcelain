import { Schema } from 'effect';

export class UnsupportedDatabaseVersionError extends Schema.TaggedError<UnsupportedDatabaseVersionError>()(
  'UnsupportedDatabaseVersionError',
  { writtenBy: Schema.Literals(['older', 'newer']) },
) {
  override get message() {
    return this.writtenBy === 'older'
      ? 'This Porcelain cannot read the saved data because an older version wrote it. Start Porcelain 1.7.1 once, then start this version again.'
      : 'This Porcelain cannot read the saved data because a newer version wrote it. Update Porcelain, then start it again.';
  }
}
