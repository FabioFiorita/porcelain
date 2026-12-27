import { page as browserPage } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';

const SCENARIO = '.git/porcelain-fake-walkthrough';

test('a walkthrough finished in another worktree is announced, stays New until opened, then counts its calls', async ({
  repo,
  codingTool,
  render,
}) => {
  await browserPage.viewport(1280, 896);
  await repo.worktree('elsewhere');
  await repo.branch('feature');
  await repo.switch('feature');
  await repo.write('notes.md', 'first line\n');
  await repo.commit('Add notes');
  await codingTool.install();
  await repo.write(SCENARIO, 'hold');
  const { page } = await render.route('/');
  const sidebar = page.getByRole('navigation', {
    name: 'Projects and worktrees',
    exact: true,
  });
  await sidebar.getByRole('button', { name: /^feature,/ }).click();
  await page
    .getByRole('button', { name: 'Write walkthrough', exact: true })
    .click();
  await expect
    .element(
      sidebar.getByRole('button', { name: /, Writing walkthrough, Current$/ }),
    )
    .toBeVisible();

  await sidebar.getByRole('button', { name: /^elsewhere,/ }).click();
  await expect
    .element(sidebar.getByRole('button', { name: /^elsewhere,.*, Current$/ }))
    .toBeVisible();
  await repo.remove(SCENARIO);
  await expect
    .element(page.getByText('Walkthrough ready', { exact: true }))
    .toBeVisible();
  await expect
    .element(sidebar.getByRole('button', { name: /, New walkthrough$/ }))
    .toBeVisible();

  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect
    .element(
      page.getByRole('heading', {
        name: 'Teach the sample to explain itself',
        exact: true,
      }),
    )
    .toBeVisible();
  await expect
    .element(
      sidebar.getByRole('button', { name: /, 1 call to make, Current$/ }),
    )
    .toBeVisible();

  await page.getByRole('button', { name: 'Mark decided', exact: true }).click();
  await expect
    .element(sidebar.getByRole('button', { name: /call to make/ }))
    .not.toBeInTheDocument();
});
