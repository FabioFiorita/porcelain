import { readPullRequestResponseSchema } from '@porcelain/contracts/projects';
import { Schema } from 'effect';
import { expect, test } from './fixtures.ts';
import { archiveFixture } from '../kit/archive-fixture.ts';

test('the composer uses the repository supplied by the PR read and gates older servers', async ({
  pairedPage: page,
  server,
  app,
  world,
}) => {
  const project = await server.project();
  const main = project.worktrees.find((row) => row.main)?.path;
  if (!main) throw new Error('Missing main checkout');
  await archiveFixture(main);
  const draft = 'Check the release notes.';
  const repository = { owner: 'old_owner', repo: 'old-name' };
  const response = await world.read({
    server: 'this',
    target: 'network',
    path: `/api/projects/${project.id}/pull-requests/423`,
  });
  expect(response.status).toBe(200);
  const answer = Schema.decodeUnknownSync(readPullRequestResponseSchema)(
    response.body,
  );
  if (answer.kind !== 'available') throw new Error('Missing fixture PR');
  const { repository: _repository, ...pullRequest } = answer.pullRequest;
  let legacy = true;
  await page.route('**/pull-requests/423', (route) =>
    route.fulfill({
      json: {
        ...answer,
        pullRequest: legacy ? pullRequest : { ...pullRequest, repository },
      },
    }),
  );
  let posted: unknown;
  await page.route('**/pull-requests/423/comments', async (route) => {
    posted = route.request().postDataJSON();
    await route.fulfill({
      status: 400,
      json: {
        statusCode: 400,
        error: 'Bad Request',
        message: 'Invalid request',
      },
    });
  });

  await page.setViewportSize({ width: 1440, height: 896 });
  await app.reload();
  await page.getByRole('button', { name: /^Open PR #423/ }).click();
  const composer = page.getByRole('form', { name: 'Comment on GitHub' });
  const input = composer.getByRole('textbox');
  const submit = composer.getByRole('button', { name: 'Comment', exact: true });
  await input.fill(draft);
  await expect(submit).toBeDisabled();
  await expect(composer).toContainText(
    'Update Porcelain on this computer before commenting on GitHub.',
  );
  expect(posted).toBeUndefined();

  legacy = false;
  await page.reload();
  await input.fill(draft);
  await submit.click();
  await expect(composer.getByRole('alert')).toHaveText('Invalid request');
  await expect(input).toHaveValue(draft);
  expect(posted).toEqual({ repository, comment: draft });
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
      await expect(openPullRequest).toHaveText('#423');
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
