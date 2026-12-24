export type ListCommitsInput = {
  worktreeId: string;
  limit: number | undefined;
  after: readonly string[] | undefined;
  tip: string | undefined;
};
