import type { CommitDiffs } from './commit-history.ts';

export type ReadCommitDiffsInput = {
  worktreeId: string;
  oid: string;
  parent: number | undefined;
  paths: readonly (readonly string[])[];
  hideWhitespace?: boolean | undefined;
};

export type ReadCommitDiffsResult = CommitDiffs;
