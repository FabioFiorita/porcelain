import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import ChangesTabRoute from '../../src/app/(tabs)/(walkthrough,changes,files,history)/changes';
import { routerNavigations } from '../native/expo-router';
import { demoWorkspace, usePhoneScreen } from '../kit/screen';

describe('The Changes tab on a phone', () => {
  const { show } = usePhoneScreen();

  it('asks for a worktree before it shows changes', async () => {
    await show(<ChangesTabRoute />, { computer: 'demo' });
    await expect.element(page.getByText('No worktree selected')).toBeVisible();
    await page.getByRole('button', { name: 'Choose worktree' }).click();
    await expect
      .element(page.getByRole('button', { name: /^Review / }))
      .not.toBeInTheDocument();
  });

  it('lists the uncommitted file and opens its diff', async () => {
    await show(<ChangesTabRoute />);
    const file = page.getByRole('button', {
      name: 'Review src/welcome.ts, Modified, unstaged, Unreviewed',
    });
    await file.click();
    expect(routerNavigations()).toEqual([
      {
        action: 'push',
        pathname: '/review-file',
        params: {
          workspace: demoWorkspace,
          comparison: 'worktree',
          path: 'src/welcome.ts',
        },
      },
    ]);
  });

  it('opens the worktree pull request', async () => {
    await show(<ChangesTabRoute />);
    await page.getByRole('button', { name: 'Pull request #7' }).click();
    expect(routerNavigations()).toEqual([
      expect.objectContaining({ pathname: '/pull-request' }),
    ]);
  });
});
