import { Schema } from 'effect';

export class DatabaseCopyError extends Schema.TaggedError<DatabaseCopyError>()(
  'DatabaseCopyError',
  { path: Schema.String, reason: Schema.String },
) {
  override get message() {
    return `Porcelain copies its database before an update changes it, and it could not write ${this.path}: ${this.reason}. The database was not changed.`;
  }
}
