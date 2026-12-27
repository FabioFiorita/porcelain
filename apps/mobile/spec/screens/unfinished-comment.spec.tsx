import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import ReviewFileRoute from '../../src/app/(tabs)/(walkthrough,changes,files,history)/review-file';
import ChangesRoute from '../../src/app/(tabs)/(walkthrough,changes,files,history)/changes';
import CommentRoute from '../../src/app/comment';
import PublishCommentsRoute from '../../src/app/publish-comments';
import { postsTo } from '../native/demo-transport';
import { demoWorkspace, usePhoneScreen } from '../kit/screen';

const params = { workspace: demoWorkspace };
const onFile = {
  params: {
    ...params,
    anchor: JSON.stringify({ kind: 'file', path: 'src/welcome.ts' }),
  },
};
const diff = {
  params: { ...params, comparison: 'worktree', path: 'src/welcome.ts' },
};

describe('A comment left half-written on a phone', () => {
  const { show, restart } = usePhoneScreen();
  const box = page.getByRole('textbox', { name: 'New comment' });

  it('is shown beside the diff, comes back after the app restarts, and is gone once discarded', async () => {
    await show(<CommentRoute />, { route: onFile });
    await box.fill('Say why “friend” is');
    await show(<ReviewFileRoute />, { computer: 'kept', route: diff });
    const note = page.getByText('File · Unfinished: Say why “friend” is');
    await expect.element(note).toBeVisible();
    await show(<ChangesRoute />, { computer: 'kept', route: { params } });
    await expect
      .element(
        page.getByRole('button', { name: /^Publish review, .*1 unfinished/ }),
      )
      .toBeVisible();

    restart();
    await show(<CommentRoute />, { computer: 'kept', route: onFile });
    await expect.element(box).toHaveValue('Say why “friend” is');
    await page.getByRole('button', { name: 'Discard', exact: true }).click();
    await show(<ReviewFileRoute />, { computer: 'kept', route: diff });
    await expect
      .element(page.getByText('const trimmed = name.trim();'))
      .toBeVisible();
    await expect.element(note).not.toBeInTheDocument();
  });

  it('can be finished from Publish review', async () => {
    await show(<CommentRoute />, { route: onFile });
    await box.fill('Trim the name first.');
    await show(<PublishCommentsRoute />, {
      computer: 'kept',
      route: { params },
    });
    await expect.element(page.getByText('Unfinished · 1')).toBeVisible();
    await expect.element(box).toHaveValue('Trim the name first.');
    await page.getByRole('button', { name: 'Comment', exact: true }).click();
    await expect.poll(() => postsTo('/comments')).toHaveLength(1);
    await expect
      .element(page.getByText('Unfinished · 1'))
      .not.toBeInTheDocument();
  });
});
