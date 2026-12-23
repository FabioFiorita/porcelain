import { userEvent } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';
import { reviewLayout } from './review-layout.ts';

test('text search opens a document at the line that matches', async ({
  render,
  repo,
}) => {
  await repo.write('guide.md', '# Guide\n\nA Needle in the guide\n');
  const page = await render.workspace();
  await expect
    .element(page.getByRole('region', { name: 'Review content', exact: true }))
    .toBeVisible();
  await userEvent.keyboard('{ControlOrMeta>}{Shift>}f{/Shift}{/ControlOrMeta}');
  await page
    .getByRole('combobox', { name: 'Find text in all files', exact: true })
    .fill('needle');
  await page
    .getByRole('option', {
      name: 'guide.md, line 3: A Needle in the guide',
      exact: true,
    })
    .click();
  await expect
    .element(page.getByRole('tab', { name: 'Source', exact: true }))
    .toHaveAttribute('aria-selected', 'true');
  await expect
    .poll(() =>
      reviewLayout.highlightedCode(
        page.getByRole('region', { name: 'Review content', exact: true }),
      ),
    )
    .toContain('A Needle in the guide');
});
