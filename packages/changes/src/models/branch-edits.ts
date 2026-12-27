import type { ChangeKind } from '@porcelain/kernel/models';
import type { ChangeDiffContent } from './change-diff.ts';

export type EditedFile = {
  path: string;
  status: ChangeKind;
  sameContent: boolean;
  content: ChangeDiffContent | undefined;
};

export type FileEdit = {
  path: string;
  added: number | undefined;
  removed: number | undefined;
  edit: 'none' | 'imports' | 'repeated' | 'edited';
  origin: { path: string; lines: number; of: number } | undefined;
  removedTests: { name: string; nowIn: string | undefined }[];
  addedTests: number;
};

export type ReadBranchEditsInput = {
  worktreeId: string;
  base: string | undefined;
};

export type ReadBranchEditsResult = {
  headOid: string;
  mergeBaseOid: string | undefined;
  files: FileEdit[];
};
