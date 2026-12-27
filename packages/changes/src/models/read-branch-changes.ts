import type { BranchChanges } from './branch-changes.ts';

export type ReadBranchChangesInput = {
  worktreeId: string;
  base: string | undefined;
  paths?: readonly string[] | undefined;
};

export type ReadBranchChangesResult = BranchChanges;
