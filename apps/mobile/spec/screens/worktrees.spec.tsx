import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import { WorktreesScreen } from '../../src/features/projects';
import { clipboardText } from '../native/expo-clipboard';
import { routerNavigations } from '../native/expo-router';
import { demoComputer, usePhoneScreen } from '../kit/screen';

const demoWorktree = page.getByRole('button', {
  name: /^A warmer welcome for every visitor, feat\/welcome-message/,
});

describe('Worktrees on a phone', () => {
  const { show } = usePhoneScreen();

  it('finds a worktree by its branch and says when nothing matches', async () => {
    await show(<WorktreesScreen />, { computer: 'demo' });
    const search = page.getByRole('textbox', { name: 'Search worktrees' });
    await search.fill('welcome-message');
    await expect.element(demoWorktree).toBeVisible();
    await search.fill('no-such-branch');
    await expect.element(page.getByText('No matching worktrees')).toBeVisible();
    await expect.element(demoWorktree).not.toBeInTheDocument();
  });

  it('marks the worktree it opens', async () => {
    await show(<WorktreesScreen />, { computer: 'demo' });
    await expect
      .element(demoWorktree)
      .toHaveAttribute('aria-selected', 'false');
    await demoWorktree.getByText('Hello Garden', { exact: true }).click();
    await expect.element(demoWorktree).toHaveAttribute('aria-selected', 'true');
  });

  it('copies a worktree path from its project menu', async () => {
    await show(<WorktreesScreen />, { computer: 'demo' });
    await page.getByRole('menuitem', { name: 'Copy path' }).click();
    await expect.poll(clipboardText).toBe('/demo/hello-garden');
  });

  it('filters by computer and project from one Filter control', async () => {
    await show(<WorktreesScreen />, { computer: 'demo' });
    await expect.element(demoWorktree).toBeVisible();
    await expect
      .element(page.getByText('All environments'))
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole('group', { name: 'Computers' }))
      .toBeVisible();
    await page
      .getByRole('menuitemcheckbox', { name: 'Hello Garden · Demo computer' })
      .click();
    await expect.element(page.getByText('No matching worktrees')).toBeVisible();
    await page.getByRole('menuitem', { name: 'Clear filters' }).click();
    await expect.element(demoWorktree).toBeVisible();
  });

  it('opens a single checkout’s failing pull request without opening the checkout', async () => {
    await show(<WorktreesScreen />, { computer: 'demo' });
    const pullRequest = page.getByRole('button', {
      name: 'Open pull request #7, Hello Garden, Demo computer, Checks failed',
    });
    await expect.element(pullRequest).toHaveTextContent('#7 failing');
    await pullRequest.click();
    await expect.poll(routerNavigations).toContainEqual({
      action: 'push',
      pathname: '/pull-request',
      params: {
        environment: demoComputer,
        projectId: 'f5dd81bf-c039-4345-927a-e55315a50029',
        number: '7',
      },
    });
    await expect
      .element(demoWorktree)
      .toHaveAttribute('aria-selected', 'false');
  });

  it('says to pair a computer before there is anything to open', async () => {
    await show(<WorktreesScreen />, { computer: 'no computer' });
    await expect
      .element(page.getByRole('button', { name: 'Add computer' }))
      .toBeVisible();
  });
});
