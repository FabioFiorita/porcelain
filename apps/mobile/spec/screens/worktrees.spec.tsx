import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import { WorktreesScreen } from '../../src/features/projects';
import { clipboardText } from '../native/expo-clipboard';
import { usePhoneScreen } from '../kit/screen';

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
    await demoWorktree.click();
    await expect.element(demoWorktree).toHaveAttribute('aria-selected', 'true');
  });

  it('copies a worktree path from its project menu', async () => {
    await show(<WorktreesScreen />, { computer: 'demo' });
    await page.getByRole('menuitem', { name: 'Copy path' }).click();
    await expect.poll(clipboardText).toBe('/demo/hello-garden');
  });

  it('says to pair a computer before there is anything to open', async () => {
    await show(<WorktreesScreen />, { computer: 'no computer' });
    await expect
      .element(page.getByRole('button', { name: 'Add computer' }))
      .toBeVisible();
  });
});
