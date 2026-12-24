import type {
  DefaultCheckout,
  ListedPullRequest,
} from '../models/default-checkout.ts';

export function defaultCheckoutPulls(
  pulls: readonly ListedPullRequest[],
  defaultCheckout: DefaultCheckout | undefined,
  everyOpen: boolean,
): {
  titles: readonly { branch: string; title: string }[];
  isClosed: (number: number) => boolean;
} {
  const listed = new Map(pulls.map((pull) => [pull.number, pull.open]));
  return {
    titles: pulls
      .filter(
        (pull) =>
          pull.open ||
          defaultCheckout === undefined ||
          pull.branch !== defaultCheckout.branch,
      )
      .map(({ branch, title }) => ({ branch, title })),
    isClosed: (number) => {
      const open = listed.get(number);
      return open === undefined ? everyOpen : !open;
    },
  };
}
