import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import ChangesTabRoute from '../../src/app/(tabs)/(walkthrough,changes,files,history)/changes';
import ReviewFileRoute from '../../src/app/(tabs)/(walkthrough,changes,files,history)/review-file';
import CommentRoute from '../../src/app/comment';
import { routerNavigations } from '../native/expo-router';
import { demoWorkspace, usePhoneScreen } from '../kit/screen';

const welcomeDiff = {
  params: {
    workspace: demoWorkspace,
    comparison: 'worktree',
    path: 'src/welcome.ts',
  },
};

describe('Reviewing a changed file on a phone', () => {
  const { show } = usePhoneScreen();

  it('shows the removed and added lines', async () => {
    await show(<ReviewFileRoute />, { route: welcomeDiff });
    await expect
      .element(page.getByText('return `Hello, ${name}!`;'))
      .toHaveAttribute('data-kind', 'removed');
    await expect
      .element(page.getByText('const trimmed = name.trim();'))
      .toHaveAttribute('data-kind', 'added');
  });

  it('marks the file reviewed, and Changes says so', async () => {
    await show(<ReviewFileRoute />, { route: welcomeDiff });
    await page.getByRole('button', { name: 'Mark reviewed' }).click();
    await expect
      .element(page.getByRole('button', { name: 'Unmark reviewed' }))
      .toBeVisible();
    await show(<ChangesTabRoute />, { computer: 'kept' });
    await expect
      .element(
        page.getByRole('button', {
          name: 'Review src/welcome.ts, Modified, unstaged, Reviewed',
        }),
      )
      .toBeVisible();
  });

  it('writes a comment on the file and shows it beside the diff', async () => {
    await show(<ReviewFileRoute />, { route: welcomeDiff });
    await page.getByRole('button', { name: 'Comment on this file' }).click();
    const [opened = {}] = routerNavigations();
    expect(opened).toMatchObject({ pathname: '/comment' });
    await show(<CommentRoute />, { computer: 'kept', route: opened });
    await page
      .getByRole('textbox', { name: 'New comment' })
      .fill('Say why “friend” is the fallback.');
    await page.getByRole('button', { name: 'Comment', exact: true }).click();
    await expect.poll(routerNavigations).toContainEqual({ action: 'back' });
    await show(<ReviewFileRoute />, { computer: 'kept', route: welcomeDiff });
    await expect
      .element(
        page.getByText('File · Draft: Say why “friend” is the fallback.'),
      )
      .toBeVisible();
  });
});
