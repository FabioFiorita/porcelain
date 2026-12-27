import { Schema } from 'effect';

const messages = {
  'too-many-files': 'This change has too many files to organize.',
  'unsupported-model': 'The selected model cannot organize a diff.',
  'tool-missing': 'The selected coding CLI is not installed.',
  'tool-failed':
    'The coding CLI stopped before it finished. Check that it is signed in, then try again.',
  'unusable-answer': 'The agent gave no usable answer. Try again.',
} as const;

export class DiffNotOrganizedError extends Schema.TaggedError<DiffNotOrganizedError>()(
  'DiffNotOrganizedError',
  {
    reason: Schema.Literals([
      'too-many-files',
      'unsupported-model',
      'tool-missing',
      'tool-failed',
      'unusable-answer',
    ]),
  },
) {
  override get message() {
    return messages[this.reason];
  }
}
