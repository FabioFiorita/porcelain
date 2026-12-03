export type ListedPullRequest = {
  readonly number: number;
  readonly branch: string;
  readonly title: string;
  readonly open: boolean;
};

export type DefaultCheckout = {
  readonly worktreeId: string;
  readonly branch: string | undefined;
};
