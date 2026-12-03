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

export function defaultCheckoutPulls(
  pulls: readonly ListedPullRequest[],
  defaultCheckout: DefaultCheckout | undefined,
): {
  titles: readonly { branch: string; title: string }[];
  open: readonly number[];
} {
  return {
    titles: pulls
      .filter(
        (pull) =>
          pull.open ||
          defaultCheckout === undefined ||
          pull.branch !== defaultCheckout.branch,
      )
      .map(({ branch, title }) => ({ branch, title })),
    open: pulls.filter((pull) => pull.open).map((pull) => pull.number),
  };
}
