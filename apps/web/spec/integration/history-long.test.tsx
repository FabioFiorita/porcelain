import { page, userEvent } from 'vite-plus/test/browser';
import { expect, expectInputFocus, test } from './fixtures.tsx';

test('a long History draws rows near the view and keeps the selected commit', async ({
  render,
  repo,
  reviewLayout,
}) => {
  await page.viewport(1280, 896);
  try {
    for (let index = 1; index <= 80; index++) {
      await repo.write('notes.md', `Step ${index}\n`);
      await repo.commit(`Write step ${index}`);
    }
    const workspace = await render.workspace();
    const navigation = workspace.getByRole('navigation', {
      name: 'Side panel',
      exact: true,
    });
    await navigation
      .getByRole('button', { name: 'History', exact: true })
      .click();
    const history = workspace.getByRole('region', {
      name: 'History reading area',
      exact: true,
    });
    const list = history.getByRole('list', { name: 'Commits', exact: true });
    const newest = list.getByRole('button', { name: /^Write step 80 / });
    await newest.click();
    await expectInputFocus(newest);

    reviewLayout.scrollHistoryToEnd(history);
    await expect
      .poll(() => reviewLayout.historyScrollTop(history))
      .toBeGreaterThan(0);
    reviewLayout.scrollHistoryToEnd(history);
    await expect
      .element(history.getByText('Start of history.', { exact: true }))
      .toBeInTheDocument();
    reviewLayout.scrollHistoryToEnd(history);
    const oldest = list.getByRole('button', { name: /^Initial commit / });
    await expect.element(oldest).toBeInTheDocument();
    await expect
      .element(list.getByRole('button', { name: /^Write step 40 / }))
      .not.toBeInTheDocument();
    await expect
      .element(list.getByRole('listitem').first())
      .toHaveAttribute('aria-setsize', '81');

    await expectInputFocus(newest);
    await userEvent.keyboard('{ArrowDown}');
    const next = list.getByRole('button', { name: /^Write step 79 / });
    await expectInputFocus(next);
    await expect
      .element(
        workspace.getByRole('heading', { name: 'Write step 79', exact: true }),
      )
      .toBeVisible();
    await expect.element(next).toHaveAttribute('aria-pressed', 'true');

    reviewLayout.scrollHistoryToEnd(history);
    await oldest.click();
    await expect
      .poll(() => reviewLayout.historyScrollTop(history))
      .toBeGreaterThan(0);
    const position = reviewLayout.historyScrollTop(history);
    await navigation
      .getByRole('button', { name: 'Files', exact: true })
      .click();
    await navigation
      .getByRole('button', { name: 'History', exact: true })
      .click();
    await expect.element(oldest).toHaveAttribute('aria-pressed', 'true');
    await expect
      .poll(() => reviewLayout.historyScrollTop(history))
      .toBe(position);
  } finally {
    await page.viewport(414, 896);
  }
});
