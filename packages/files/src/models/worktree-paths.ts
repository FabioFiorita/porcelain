export type WorktreePathsReadInput = {
  worktreeId: string;
};

export type WorktreePathsRead =
  | { kind: 'listed'; paths: string[] }
  | { kind: 'too-large' };

export type ListWorktreePathsInput = {
  worktreeId: string;
};

export type ListWorktreePathsResult = {
  worktreeId: string;
  paths: string[];
};
