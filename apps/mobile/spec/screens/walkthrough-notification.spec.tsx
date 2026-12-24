import { Schema } from 'effect';
import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import { WorktreesScreen } from '../../src/features/projects';
import { openNotification } from '../native/expo-notifications';
import { routerNavigations } from '../native/expo-router';
import { demoWorkspace, usePhoneScreen } from '../kit/screen';

const [environmentId, projectId, worktreeId] = Schema.decodeUnknownSync(
  Schema.Array(Schema.String),
)(JSON.parse(demoWorkspace));

describe('Opening a Walkthrough notification', () => {
  const { show } = usePhoneScreen();

  it('selects its worktree and shows Walkthrough', async () => {
    await show(<WorktreesScreen />, { computer: 'demo' });
    const worktree = page.getByRole('button', {
      name: /^A warmer welcome for every visitor, feat\/welcome-message/,
    });
    await expect.element(worktree).toHaveAttribute('aria-selected', 'false');

    openNotification({ environmentId, projectId, worktreeId });

    await expect.element(worktree).toHaveAttribute('aria-selected', 'true');
    await expect
      .poll(routerNavigations)
      .toEqual([
        { action: 'navigate', pathname: '/(tabs)/(walkthrough)/walkthrough' },
      ]);
  });

  it('says so when the computer is no longer paired', async () => {
    await show(<WorktreesScreen />, { computer: 'no computer' });

    openNotification({ environmentId, projectId, worktreeId });

    await expect
      .element(page.getByText(/^That environment is no longer paired/))
      .toBeVisible();
    expect(routerNavigations()).toEqual([]);
  });
});
