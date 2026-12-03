import type {
  DefaultCheckout,
  ListedPullRequest,
} from '../models/default-checkout.ts';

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
