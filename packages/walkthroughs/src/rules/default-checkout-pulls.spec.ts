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

describe('defaultCheckoutPulls', () => {
  it('drops a merged pull request title from the default checkout and keeps it on other branches', () => {
    expect(
      defaultCheckoutPulls([promotion, feature], {
        worktreeId: 'default',
        branch: 'main',
      }),
    ).toEqual({
      titles: [
        {
          branch: 'order-worktrees',
          title: 'Order worktrees by their last commit',
        },
      ],
      open: [],
    });
  });

  it('keeps the open pull request on the default checkout when a merged one shares the branch', () => {
    expect(
      defaultCheckoutPulls([next, promotion], {
        worktreeId: 'default',
        branch: 'main',
      }),
    ).toEqual({
      titles: [{ branch: 'main', title: 'Promote 0.90.0' }],
      open: [1101],
    });
  });

  it('keeps every title when the project has no default checkout', () => {
    expect(defaultCheckoutPulls([promotion], undefined)).toEqual({
      titles: [{ branch: 'main', title: 'Promote 0.89.2' }],
      open: [],
    });
  });
});
