import { describe, expect, it } from 'vite-plus/test';
import { commitFormDefaults, draftIsStale } from './commit-form.ts';

const looked = {
  statusToken: 'token',
  changes: [],
  files: [
    { path: 'README.md', fingerprint: 'readme-seen' },
    { path: 'notes.md', fingerprint: 'notes-seen' },
    { path: 'gone.md', fingerprint: null },
  ],
};

describe('draftIsStale', () => {
  it('keeps a draft whose files carry the fingerprints the dialog looked at', () => {
    expect(
      draftIsStale(looked, [
        { path: 'README.md', fingerprint: 'readme-seen' },
        { path: 'notes.md', fingerprint: 'notes-seen' },
      ]),
    ).toBe(false);
  });

  it('flags a draft when one of its files was drafted from other content than the dialog looked at', () => {
    expect(
      draftIsStale(looked, [
        { path: 'README.md', fingerprint: 'readme-seen' },
        { path: 'notes.md', fingerprint: 'notes-drafted' },
      ]),
    ).toBe(true);
  });

  it('flags a draft of a file that is no longer a change or has no content to compare', () => {
    expect([
      draftIsStale(looked, [{ path: 'committed.md', fingerprint: 'print' }]),
      draftIsStale(looked, [{ path: 'gone.md', fingerprint: 'print' }]),
    ]).toEqual([true, true]);
  });

  it('ignores changed files the draft did not cover', () => {
    expect(
      draftIsStale(looked, [{ path: 'README.md', fingerprint: 'readme-seen' }]),
    ).toBe(false);
  });

  it('ignores drafted files an earlier group already committed, which leave the look', () => {
    expect([
      draftIsStale(
        looked,
        [
          { path: 'committed.md', fingerprint: 'print' },
          { path: 'README.md', fingerprint: 'readme-seen' },
        ],
        new Set(['committed.md']),
      ),
      draftIsStale(
        looked,
        [
          { path: 'committed.md', fingerprint: 'print' },
          { path: 'notes.md', fingerprint: 'notes-drafted' },
        ],
        new Set(['committed.md']),
      ),
    ]).toEqual([false, true]);
  });
});

describe('commitFormDefaults', () => {
  const typed = { text: 'Half a message', head: 'a' };
  const messages = (head: string, last: string) => {
    const { message, amendMessage } = commitFormDefaults(
      'commit',
      { commit: typed, amend: typed },
      head,
      last,
    );
    return { message, amendMessage };
  };

  it('brings typed messages back', () => {
    expect(messages('a', 'Last')).toEqual({
      message: 'Half a message',
      amendMessage: 'Half a message',
    });
  });

  it('keeps a commit message over a new commit, but not the words for a replaced commit', () => {
    expect(messages('b', 'Another commit')).toEqual({
      message: 'Half a message',
      amendMessage: 'Another commit',
    });
  });

  it('does not offer a message again when its commit worked and the page never heard', () => {
    expect(messages('b', 'Half a message\n').message).toBe('');
  });
});
