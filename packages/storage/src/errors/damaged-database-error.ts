import { Schema } from 'effect';

export class DamagedDatabaseError extends Schema.TaggedError<DamagedDatabaseError>()(
  'DamagedDatabaseError',
  { path: Schema.String, copy: Schema.UndefinedOr(Schema.String) },
) {
  override get message() {
    const next =
      this.copy === undefined
        ? 'Porcelain then starts with an empty database.'
        : `Then copy ${this.copy} to that name to return to how it was before the last update, or start with an empty database.`;
    return `The database at ${this.path} is damaged, so Porcelain cannot start. Move that file and any -wal and -shm files beside it out of the folder. ${next}`;
  }
}
