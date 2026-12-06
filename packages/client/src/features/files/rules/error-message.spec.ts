import { EntryExistsError, PathNotFoundError } from '@porcelain/files/errors';
import { describe, expect, it } from 'vite-plus/test';
import {
  createEntryErrorMessage,
  surfaceErrorMessage,
} from './error-message.ts';

describe('surfaceErrorMessage', () => {
  it('shows the reason a connection error gives and hides any other failure', () => {
    const error = new Error('Reopen Porcelain to continue safely.');
    error.name = 'ConnectionError';
    expect([
      surfaceErrorMessage(error),
      surfaceErrorMessage(new Error('parser detail')),
    ]).toEqual([
      'Reopen Porcelain to continue safely.',
      'This review surface could not be loaded. Try again.',
    ]);
  });
});

describe('createEntryErrorMessage', () => {
  const missing = new PathNotFoundError();

  it('names the missing folder when creating inside it', () => {
    expect(createEntryErrorMessage('docs', 'newdir/x.md', missing)).toBe(
      'The folder docs/newdir doesn’t exist. Create it first.',
    );
  });

  it('keeps the server reason for other failures', () => {
    expect(
      createEntryErrorMessage('docs', 'x.md', new EntryExistsError()),
    ).toBe(new EntryExistsError().message);
    expect(createEntryErrorMessage('gone', 'x.md', missing)).toBe(
      'Path not found',
    );
  });
});
