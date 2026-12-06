import { page, userEvent } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';

test('History finds a commit by subject or short id and Escape brings the whole list back', async ({
  render,
  repo,
}) => {
  await page.viewport(1280, 896);
  try {
    await repo.write('notes.md', 'First\n');
    await repo.commit('Plant the garden beds');
    await repo.write('notes.md', 'Second\n');
    const watered = await repo.commit('Water the seedlings');
    const shortId = /\[\S+ ([0-9a-f]{7,})\]/u.exec(watered)?.[1]?.slice(0, 7);
    await repo.write('notes.md', 'Uncommitted\n');
    const workspace = await render.workspace();
    await workspace
      .getByRole('navigation', { name: 'Side panel', exact: true })
      .getByRole('button', { name: 'History', exact: true })
      .click();
    const sidebar = workspace.getByRole('complementary', {
      name: 'Review sidebar',
      exact: true,
    });
    const list = sidebar.getByRole('list', { name: 'Commits', exact: true });
    const search = sidebar.getByRole('searchbox', {
      name: 'Search commits',
      exact: true,
    });
    const uncommitted = sidebar.getByRole('button', {
      name: /^Uncommitted changes/,
    });
    await expect.element(uncommitted).toBeVisible();

    await search.fill('GARDEN');
    await expect
      .element(list.getByRole('button', { name: /^Plant the garden beds / }))
      .toBeVisible();
    await expect
      .element(list.getByRole('listitem').first())
      .toHaveAttribute('aria-setsize', '1');
    await expect.element(uncommitted).not.toBeInTheDocument();

    await search.fill(` ${shortId?.toUpperCase()} `);
    await expect
      .element(list.getByRole('button', { name: /^Water the seedlings / }))
      .toBeVisible();
    await expect
      .element(list.getByRole('listitem').first())
      .toHaveAttribute('aria-setsize', '1');

    await search.fill('harvest');
    await expect
      .element(sidebar.getByText('No commits match.', { exact: true }))
      .toBeVisible();
    await expect.element(list.getByRole('listitem')).not.toBeInTheDocument();

    await userEvent.keyboard('{Escape}');
    await expect.element(search).toHaveValue('');
    await expect.element(uncommitted).toBeVisible();
    await expect
      .element(list.getByRole('button', { name: /^Initial commit / }))
      .toBeVisible();
    await expect
      .element(list.getByRole('listitem').first())
      .toHaveAttribute('aria-setsize', '3');
  } finally {
    await page.viewport(414, 896);
  }
});
