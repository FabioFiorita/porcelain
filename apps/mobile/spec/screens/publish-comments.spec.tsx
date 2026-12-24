import { publishReviewRequestSchema } from '@porcelain/contracts/comments';
import { Schema } from 'effect';
import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import CommentRoute from '../../src/app/comment';
import PublishCommentsRoute from '../../src/app/publish-comments';
import { postsTo, refuseNextPost } from '../native/demo-transport';
import { demoWorkspace, usePhoneScreen } from '../kit/screen';

const reviews = () => postsTo('/comments/review');
const postedTexts = (review: unknown) =>
  Object.values(
    Schema.decodeUnknownSync(publishReviewRequestSchema)(review).bodies,
  );

describe('Publishing comments on a phone', () => {
  const { show } = usePhoneScreen();
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });

  async function previewDraft(text: string) {
    await show(<CommentRoute />, {
      route: {
        params: {
          workspace: demoWorkspace,
          anchor: JSON.stringify({ kind: 'file', path: 'src/welcome.ts' }),
        },
      },
    });
    await page.getByRole('textbox', { name: 'New comment' }).fill(text);
    await button('Comment').click();
    await expect.poll(() => postsTo('/comments')).toHaveLength(1);
    await show(<PublishCommentsRoute />, {
      computer: 'kept',
      route: { params: { workspace: demoWorkspace } },
    });
    await button('Preview review').click();
    await expect.element(page.getByText(/^Review on #7/)).toBeVisible();
    expect(reviews()).toEqual([]);
  }

  it('posts nothing until the preview is confirmed, then posts once with the edited text', async () => {
    await previewDraft('Trim the name first.');
    await page
      .getByRole('textbox', { name: /^Comment on / })
      .fill('Trim the name before greeting.');
    await button('Post review').click();
    await expect.element(button('Open on GitHub')).toBeVisible();
    expect(reviews().map(postedTexts)).toEqual([
      ['Trim the name before greeting.'],
    ]);
  });

  it('keeps the edited text after a refused post, and posts it on the next try', async () => {
    await previewDraft('Trim the name first.');
    const comment = page.getByRole('textbox', { name: /^Comment on / });
    await comment.fill('Trim the name before greeting.');
    refuseNextPost('/comments/review', () =>
      Response.json(
        {
          statusCode: 409,
          error: 'Conflict',
          message: 'The pull request moved on.',
        },
        { status: 409 },
      ),
    );
    await button('Post review').click();
    await expect.element(page.getByRole('alert')).toBeVisible();
    await expect.element(comment).toHaveValue('Trim the name before greeting.');
    await button('Post review').click();
    await expect.element(button('Open on GitHub')).toBeVisible();
    expect(reviews()).toHaveLength(2);
  });
});
