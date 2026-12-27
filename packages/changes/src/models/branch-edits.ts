import type { ChangeKind } from '@porcelain/kernel/models';
import type { ChangeDiffContent } from './change-diff.ts';

export type EditedFile = {
  path: string;
  status: ChangeKind;
  sameContent: boolean;
  content: ChangeDiffContent | undefined;
};

export type FileEdit = 'none' | 'imports' | 'repeated' | 'edited';

export type ReadBranchPatchesInput = {
  worktreeId: string;
  base: string | undefined;
};

export type ReadBranchPatchesResult = {
  headOid: string;
  baseRef: string;
  mergeBaseOid: string;
  files: (EditedFile & { oldPath: string | undefined })[];
};
