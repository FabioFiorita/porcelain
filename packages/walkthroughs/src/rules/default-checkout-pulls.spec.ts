import { describe, expect, it } from 'vite-plus/test';
import { defaultCheckoutPulls } from './default-checkout-pulls.ts';

const promotion = {
  number: 1093,
  branch: 'main',
  title: 'Promote 0.89.2',
  open: false,
};
const feature = {
  number: 1089,
  branch: 'order-worktrees',
  title: 'Order worktrees by their last commit',
  open: false,
};
const next = {
  number: 1101,
  branch: 'main',
  title: 'Promote 0.90.0',
  open: true,
};

const onMain = { worktreeId: 'default', branch: 'main' };

describe('defaultCheckoutPulls', () => {
  it('drops a merged pull request title from the default checkout and keeps it on other branches', () => {
    expect(
      defaultCheckoutPulls([promotion, feature], onMain, true).titles,
    ).toEqual([
      {
        branch: 'order-worktrees',
        title: 'Order worktrees by their last commit',
      },
    ]);
  });

  it('keeps the open pull request on the default checkout when a merged one shares the branch', () => {
    expect(
      defaultCheckoutPulls([next, promotion], onMain, true).titles,
    ).toEqual([{ branch: 'main', title: 'Promote 0.90.0' }]);
  });

  it('keeps every title when the project has no default checkout', () => {
    expect(defaultCheckoutPulls([promotion], undefined, true).titles).toEqual([
      { branch: 'main', title: 'Promote 0.89.2' },
    ]);
  });

  it('calls a pull request it was not given closed only when every open one was read', () => {
    const closed = (everyOpen: boolean) => {
      const { isClosed } = defaultCheckoutPulls(
        [next, promotion],
        onMain,
        everyOpen,
      );
      return [next.number, promotion.number, 7].map(isClosed);
    };
    expect(closed(true)).toEqual([false, true, true]);
    expect(closed(false)).toEqual([false, true, false]);
  });
});
