import { expect, test } from './fixtures.ts';

test('stepping through matches on a long source line keeps the active match on screen', async ({
  pairedPage: page,
  app,
  repo,
}) => {
  await page.setViewportSize({ width: 414, height: 896 });
  const path = 'statement.ts';
  await repo.write(
    path,
    `const firstTarget = "${'column,'.repeat(18)}"; export const lastTarget = 1;\n`,
  );
  await app.open(`${app.address().path}?entry=file:${path}`);
  const file = page.getByRole('tabpanel', { name: path, exact: true });
  const first = file.getByText('firstTarget', { exact: true });
  const last = file.getByText('lastTarget', { exact: true });
  await expect(first).toBeInViewport();
  await expect(last).not.toBeInViewport();

  await page.keyboard.press('ControlOrMeta+f');
  const find = file.getByRole('textbox', { name: 'Find in file', exact: true });
  await find.fill('Target');
  await expect(file.getByText('1 of 2', { exact: true })).toBeVisible();
  await expect(first).toBeInViewport();
  await find.press('Enter');
  await expect(file.getByText('2 of 2', { exact: true })).toBeVisible();
  await expect(last).toBeInViewport();
  await find.press('Shift+Enter');
  await expect(file.getByText('1 of 2', { exact: true })).toBeVisible();
  await expect(first).toBeInViewport();
});
