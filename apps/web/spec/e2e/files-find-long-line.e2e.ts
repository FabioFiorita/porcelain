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

test('finding a long line outside the viewport also works before the highlighter is ready', async ({
  pairedPage: page,
  app,
  repo,
}) => {
  await page.setViewportSize({ width: 414, height: 896 });
  const path = 'ledger.ts';
  await repo.write(
    path,
    [
      '// Ledger rows',
      ...Array.from({ length: 4000 }, () => '// Reconciled invoice'),
      `const columns = "${'column,'.repeat(18)}"; export const lastTarget = 1;`,
      '',
    ].join('\n'),
  );
  const highlighting = await app.holdFileHighlighter();
  const opening = app.open(`${app.address().path}?entry=file:${path}`);
  try {
    await highlighting.requested;
    const file = page.getByRole('tabpanel', { name: path, exact: true });
    await expect(
      file.getByRole('heading', { name: path, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Edit', exact: true }),
    ).toBeVisible();

    await page.keyboard.press('ControlOrMeta+f');
    const find = file.getByRole('textbox', {
      name: 'Find in file',
      exact: true,
    });
    await find.fill('lastTarget');
    await expect(file.getByText('1 of 1', { exact: true })).toBeVisible();
    await app.codeViewFrame();

    const match = file.getByText('lastTarget', { exact: true });
    await expect(match).not.toBeAttached();
    highlighting.release();
    await expect(match).toBeInViewport();
  } finally {
    highlighting.release();
    await opening;
  }
});
