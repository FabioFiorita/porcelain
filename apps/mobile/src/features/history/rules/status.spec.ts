import { expect, it } from 'vite-plus/test';
import type { ReadGitStatusResponse } from '@porcelain/contracts/changes';
import { historyStatus } from './status';

const branch = {
  name: 'topic',
  upstream: 'origin/topic',
  ahead: 0,
  behind: 0,
  remoteName: 'origin',
  sourceRef: 'refs/heads/topic',
  upstreamOid: undefined,
  stashes: [],
  discarded: [],
};

const ordinary = {
  oldPath: 'file.ts',
  newPath: 'file.ts',
  oldMode: '100644',
  newMode: '100644',
  oldOid: undefined,
  newOid: undefined,
  supported: true,
};
it('counts a file once across staged and unstaged changes', () => {
  expect(
    historyStatus(
      {
        branch,
        changes: [
          { ...ordinary, kind: 'modified', scope: 'staged' },
          { ...ordinary, kind: 'modified', scope: 'unstaged' },
        ],
      },
      null,
    ).uncommitted,
  ).toBe('1 file');
});

it('counts untracked, deleted, renamed and conflicted files', () => {
  const changes: ReadGitStatusResponse['changes'] = [
    { scope: 'untracked', path: 'new.ts' },
    { scope: 'unmerged', path: 'conflict.ts', conflict: 'both-modified' },
    {
      ...ordinary,
      scope: 'unstaged',
      kind: 'deleted',
      oldPath: 'deleted.ts',
      newPath: undefined,
    },
    {
      ...ordinary,
      scope: 'staged',
      kind: 'renamed',
      oldPath: 'old.ts',
      newPath: 'renamed.ts',
    },
    {
      ...ordinary,
      scope: 'unstaged',
      kind: 'modified',
      oldPath: 'renamed.ts',
      newPath: 'renamed.ts',
    },
  ];
  expect(historyStatus({ branch, changes }, null).uncommitted).toBe('4 files');
});

it('retains the branch and uncommitted files in an empty repository', () => {
  expect(
    historyStatus(
      {
        branch: { ...branch, name: 'new', upstream: undefined },
        changes: [{ scope: 'untracked', path: 'first.ts' }],
      },
      { tipOid: undefined, head: { kind: 'unborn', ref: 'refs/heads/new' } },
    ),
  ).toEqual({
    name: 'new',
    counts: null,
    upstream: 'No upstream',
    uncommitted: '1 file',
  });
});
