import { describe, expect, it } from 'vite-plus/test';
import { gitActionTarget } from './git-action-target.ts';

const readme = { path: 'README.md', fingerprint: 'a'.repeat(64) };

describe('gitActionTarget', () => {
  it('checks the whole change list before a stash', () => {
    expect(
      gitActionTarget(
        { action: 'stash-create', message: 'Park', includeUntracked: true },
        { files: [readme] },
      ),
    ).toEqual({ kind: 'checked', paths: undefined });
  });

  it('checks the whole change list before a merge commit', () => {
    expect(
      gitActionTarget(
        { action: 'commit', message: 'Merge', paths: [] },
        { inProgress: 'merge', mergeHeadOid: 'b'.repeat(40), files: [readme] },
      ),
    ).toEqual({ kind: 'checked', paths: undefined });
  });
});
