import { expect, test } from './fixtures.ts';
import {
  archiveFixture,
  reviewSourcePosition,
} from '../kit/archive-fixture.ts';

test('returning to a pull request keeps the conversation in view', async ({
  pairedPage: page,
  server,
  app,
}) => {
  const main = (await server.project()).worktrees.find((row) => row.main)?.path;
  if (!main) throw new Error('Missing main checkout');
  await archiveFixture(main, {
    codeComment: true,
    codeCommentBody: Array.from(
      { length: 30 },
      (_, index) => `Review detail ${index + 1}.`,
    ).join('\n\n'),
    description: Array.from(
      { length: 30 },
      (_, index) => `Release note ${index + 1}.`,
    ).join('\n\n'),
  });
  await page.setViewportSize({ width: 1440, height: 896 });
  await app.reload();
  const checkout = page.getByRole('button', {
    name: /(^|, )archive-fixture,/,
  });
  await checkout.click();
  const openPull = page.getByRole('button', { name: /^Open PR #423/ });
  await openPull.click();
  const source = page.getByRole('button', {
    name: 'Open archive.txt:1',
    exact: true,
  });
  const readingPosition = () => reviewSourcePosition(source);
  const followSource = async () => {
    await expect
      .poll(async () => (await readingPosition()).room)
      .toBeGreaterThan(100);
    const { offset } = await readingPosition();
    await source.click({ scroll: 'none' });
    return offset;
  };
  const expectReturnTo = (offset: number) =>
    expect
      .poll(async () => Math.abs((await readingPosition()).offset - offset))
      .toBeLessThanOrEqual(2);

  await source.evaluate((element) =>
    element.scrollIntoView({ block: 'center' }),
  );
  const beforeTabReturn = await followSource();
  const sourceTab = page.getByRole('tab', { name: 'archive.txt', exact: true });
  await expect(sourceTab).toHaveAttribute('aria-selected', 'true');
  const pullTab = page.getByRole('tab', { name: 'PR #423', exact: true });
  await pullTab.click();
  await expectReturnTo(beforeTabReturn);

  await page
    .getByRole('article', { name: 'Pull request #423', exact: true })
    .evaluate((article) => article.parentElement?.scrollBy(0, 120));
  await expect
    .poll(async () => beforeTabReturn - (await readingPosition()).offset)
    .toBeGreaterThan(100);
  const beforeBack = await followSource();
  await expect(sourceTab).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  await expect(pullTab).toHaveAttribute('aria-selected', 'true');
  await expectReturnTo(beforeBack);
});

test('posts to a renamed repository using the identity supplied by the PR read', async ({
  pairedPage: page,
  server,
  app,
}) => {
  const main = (await server.project()).worktrees.find((row) => row.main)?.path;
  if (!main) throw new Error('Missing main checkout');
  const fixture = await archiveFixture(main, {
    commentRepository: 'old_owner/old-name',
  });
  await page.setViewportSize({ width: 1440, height: 896 });
  await app.reload();
  await page.getByRole('button', { name: /^Open PR #423/ }).click();
  const draft = 'Check the release notes.';
  const composer = page.getByRole('form', {
    name: 'Comment on GitHub',
    exact: true,
  });
  const input = composer.getByRole('textbox');
  await input.fill(draft);
  await composer.getByRole('button', { name: 'Comment', exact: true }).click();
  await expect(composer.getByRole('alert')).toHaveText(
    'GitHub may have received this comment. Check the conversation before posting again.',
  );
  await expect(input).toHaveValue(draft);
  await expect(
    page
      .getByRole('list', { name: 'Timeline', exact: true })
      .getByText(draft, { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => fixture.githubComments())
    .toEqual([
      { endpoint: 'repos/old_owner/old-name/issues/423/comments', body: draft },
    ]);
});

test('a single-checkout project keeps its pull request one click away', async ({
  pairedPage: page,
  server,
  app,
}) => {
  const project = await server.project();
  const main = project.worktrees.find((row) => row.main)?.path;
  if (!main) throw new Error('Missing main checkout');
  await archiveFixture(main, { open: true, onMain: true });
  await page.setViewportSize({ width: 1440, height: 896 });
  await app.reload();
  const sidebar = page.getByRole('navigation', {
    name: 'Projects and worktrees',
    exact: true,
  });
  const checkout = sidebar.getByRole('button', {
    name: /, Main worktree(?:,|$)/,
  });
  await expect(checkout).toHaveCount(1);
  await expect(
    sidebar.getByRole('button', {
      name: new RegExp(`^Collapse ${project.name}`),
    }),
  ).not.toBeAttached();
  const openPullRequest = sidebar.getByRole('button', {
    name: /^Open PR #423 · /,
  });
  await expect(openPullRequest).toHaveText('#423');
  const original = app.address().path;
  await openPullRequest.click();
  await expect(
    page.getByRole('tab', { name: 'PR #423', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => app.address().path).toBe(original);
});

for (const width of [1440, 414]) {
  test(`a PR opens in the current workspace and unavailable GitHub state retries without moving its card at ${width}px`, async ({
    pairedPage: page,
    server,
    app,
  }) => {
    const main = (await server.project()).worktrees.find(
      (row) => row.main,
    )?.path;
    if (!main) throw new Error('Missing main checkout');
    const fixture = await archiveFixture(main);
    try {
      await page.setViewportSize({ width, height: 896 });
      await app.reload();
      if (width === 414)
        await page
          .getByRole('button', { name: 'Toggle Sidebar', exact: true })
          .click();
      const sidebar = page.getByRole('navigation', {
        name: 'Projects and worktrees',
        exact: true,
      });
      const row = sidebar.getByRole('listitem').filter({
        has: page.getByRole('button', { name: /(^|, )archive-fixture,/ }),
      });
      await expect(row).toBeVisible();
      const openPullRequest = row.getByRole('button', {
        name: /^Open PR #423/,
      });
      await expect(openPullRequest).toBeVisible();
      await expect(openPullRequest).toHaveText('#423 merged');
      await expect(openPullRequest).toHaveAttribute('data-merged', '');
      fixture.setGitHubFailure('rate-limited');
      const original = app.address().path;
      await openPullRequest.click();
      await expect(
        page.getByRole('tab', { name: 'PR #423', exact: true }),
      ).toHaveAttribute('aria-selected', 'true');
      await expect.poll(() => app.address().path).toBe(original);
      await expect(
        page.getByText(/GitHub rate limit reached[.]/),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Try again', exact: true }),
      ).toBeEnabled();
      fixture.setGitHubFailure(undefined);
      await page
        .getByRole('button', { name: 'Try again', exact: true })
        .click();
      await expect(
        page.getByRole('article', { name: 'Pull request #423', exact: true }),
      ).toBeVisible();
      fixture.setGitHubFailure('not-found');
      await app.reload();
      await expect(
        page.getByText(/GitHub could not find this pull request/),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Back to the worktree', exact: true }),
      ).not.toBeAttached();
      await expect(
        page.getByRole('button', { name: 'Try again', exact: true }),
      ).toBeEnabled();
      fixture.setGitHubFailure(undefined);
      await page
        .getByRole('button', { name: 'Try again', exact: true })
        .click();
      await expect(
        page.getByRole('article', { name: 'Pull request #423', exact: true }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Archive', exact: true }).click();
      const dialog = page.getByRole('alertdialog', {
        name: 'Archive pull request?',
        exact: true,
      });
      await expect(dialog).toContainText(`Delete worktree: ${fixture.tree}`);
      await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
      await expect.poll(() => fixture.exists()).toBe(true);
    } finally {
      fixture.setGitHubFailure(undefined);
    }
  });
}
