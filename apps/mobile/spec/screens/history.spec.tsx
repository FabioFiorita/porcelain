import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import HistoryTabRoute from '../../src/app/(tabs)/(walkthrough,changes,files,history)/history';
import { routerNavigations } from '../native/expo-router';
import { reviewParams } from '../../src/features/workspace';
import { demoWorkspace, usePhoneScreen } from '../kit/screen';

describe('The History tab on a phone', () => {
  const { show } = usePhoneScreen();

  it('lists commits newest first, marking HEAD and each branch', async () => {
    await show(<HistoryTabRoute />);
    const commits = page.getByRole('button', { name: / · Garden team · / });
    await expect.element(commits.first()).toBeVisible();
    expect(commits.elements().map((commit) => commit.ariaLabel)).toEqual([
      'Add a welcome message · e22435d · Garden team · 11mo ago · HEAD, Branch feat/welcome-message',
      'Plant the first seed · 321b205 · Garden team · 11mo ago · Branch main',
    ]);
  });

  it('says why it cannot fetch or pull a branch without an upstream', async () => {
    await show(<HistoryTabRoute />);
    await expect
      .element(
        page.getByRole('menu', { name: 'Git actions' }).getByRole('menuitem', {
          name: 'Pull — No upstream branch to pull from.',
        }),
      )
      .toBeDisabled();
  });

  it('opens a commit', async () => {
    await show(<HistoryTabRoute />);
    await page.getByRole('button', { name: /^Plant the first seed/ }).click();
    expect(routerNavigations()).toEqual([
      {
        action: 'push',
        pathname: '/history/commit/[oid]',
        params: {
          oid: '321b205b21462d3d19e0e1928afd29ec73a5ab98',
          workspace: demoWorkspace,
        },
      },
    ]);
  });

  it('opens the uncommitted changes', async () => {
    await show(<HistoryTabRoute />);
    await page.getByRole('button', { name: /^Uncommitted changes/ }).click();
    expect(routerNavigations()).toEqual([
      {
        action: 'push',
        pathname: '/review-changes',
        params: reviewParams(demoWorkspace, { kind: 'worktree' }),
      },
    ]);
  });
});
