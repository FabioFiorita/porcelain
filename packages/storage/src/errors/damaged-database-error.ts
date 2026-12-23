import { Schema } from 'effect';

export class DamagedDatabaseError extends Schema.TaggedError<DamagedDatabaseError>()(
  'DamagedDatabaseError',
  { path: Schema.String },
) {
  override get message() {
    return `The database at ${this.path} is damaged, so Porcelain cannot start. Move that file and any -wal and -shm files beside it out of the folder. Porcelain then starts with an empty database.`;
  }
}
