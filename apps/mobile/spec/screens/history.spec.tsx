import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import HistoryTabRoute from '../../src/app/(tabs)/(walkthrough,changes,files,history)/history';
import { routerNavigations } from '../native/expo-router';
import { reviewParams } from '../../src/features/workspace';
import { demoWorkspace, usePhoneScreen } from '../kit/screen';

describe('The History tab on a phone', () => {
  const welcome =
    /^Add a welcome message · e22435d · Garden team · \d+(?:mo|y) ago · HEAD, Branch feat\/welcome-message$/;
  const seed =
    /^Plant the first seed · 321b205 · Garden team · \d+(?:mo|y) ago · Branch main$/;
  const { show } = usePhoneScreen();

  it('lists commits newest first, marking HEAD and each branch', async () => {
    await show(<HistoryTabRoute />);
    const commits = page.getByRole('button', { name: / · Garden team · / });
    await expect.element(commits.first()).toBeVisible();
    expect(commits.elements().map((commit) => commit.ariaLabel)).toEqual([
      expect.stringMatching(welcome),
      expect.stringMatching(seed),
    ]);
  });

  it('says why it cannot fetch or pull a branch without an upstream', async () => {
    await show(<HistoryTabRoute />);
    await expect
      .element(
        page.getByRole('menu', { name: 'Git actions' }).getByRole('menuitem', {
          name: 'Pull: This branch is not linked to a remote branch yet. A push usually links it.',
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

  it('finds a commit by subject or short id and clears the search', async () => {
    await show(<HistoryTabRoute />);
    const commits = page.getByRole('button', { name: / · Garden team · / });
    const uncommitted = page.getByRole('button', {
      name: /^Uncommitted changes/,
    });
    const search = page.getByRole('searchbox', { name: 'Search commits' });
    await expect.element(commits.first()).toBeVisible();

    await search.fill('SEED');
    await expect
      .poll(() => commits.elements().map((commit) => commit.ariaLabel))
      .toEqual([expect.stringMatching(seed)]);
    await expect.element(uncommitted).not.toBeInTheDocument();

    await search.fill(' e22435d ');
    await expect
      .poll(() => commits.elements().map((commit) => commit.ariaLabel))
      .toEqual([expect.stringMatching(welcome)]);

    await search.fill('harvest');
    await expect.element(page.getByText('No commits match.')).toBeVisible();
    await expect.poll(() => commits.elements().length).toBe(0);

    await search.fill('');
    await expect.poll(() => commits.elements().length).toBe(2);
    await expect.element(uncommitted).toBeVisible();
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
