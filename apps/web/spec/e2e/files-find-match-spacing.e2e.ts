import { expect, test } from './fixtures.ts';
import { fileMatchClearance } from '../kit/file-match-geometry.ts';

test('Find keeps space next to results and restores the start of the line', async ({
  pairedPage: page,
  app,
  repo,
}) => {
  await page.setViewportSize({ width: 414, height: 896 });
  const path = 'statement.ts';
  const columns = 'column,'.repeat(18);
  await repo.write(
    path,
    `const target = "${columns}"; target.includes("${columns}"); target\n`,
  );
  await app.open(`${app.address().path}?entry=file:${path}`);
  const file = page.getByRole('tabpanel', { name: path, exact: true });
  const matches = file.getByText('target', { exact: true });
  const first = matches.first();
  const middle = matches.nth(1);
  const last = matches.last();
  await expect(first).toBeInViewport();

  await page.keyboard.press('ControlOrMeta+f');
  const find = file.getByRole('textbox', { name: 'Find in file', exact: true });
  await find.fill('target');
  await expect(file.getByText('1 of 3', { exact: true })).toBeVisible();
  await find.press('Enter');
  await expect(file.getByText('2 of 3', { exact: true })).toBeVisible();
  await expect(middle).toBeInViewport();
  await find.press('Enter');
  await expect(file.getByText('3 of 3', { exact: true })).toBeVisible();
  await expect
    .poll(async () => (await last.evaluate(fileMatchClearance)).right)
    .toBeGreaterThanOrEqual(5);

  await find.press('Shift+Enter');
  await expect(file.getByText('2 of 3', { exact: true })).toBeVisible();
  await expect
    .poll(async () => {
      const { left, right } = await middle.evaluate(fileMatchClearance);
      return Math.min(left, right);
    })
    .toBeGreaterThanOrEqual(5);
  await find.press('Shift+Enter');
  await expect(file.getByText('1 of 3', { exact: true })).toBeVisible();
  await expect
    .poll(async () => (await first.evaluate(fileMatchClearance)).scrollLeft)
    .toBe(0);
});

test('Find keeps the reading position when the next match already has room', async ({
  pairedPage: page,
  app,
  repo,
}) => {
  await page.setViewportSize({ width: 414, height: 896 });
  const path = 'reading.ts';
  await repo.write(
    path,
    `const target = []; target.push("${'column,'.repeat(54)}");\n`,
  );
  await app.open(`${app.address().path}?entry=file:${path}`);
  const file = page.getByRole('tabpanel', { name: path, exact: true });
  const next = file.getByText('target', { exact: true }).last();
  await expect(next).toBeInViewport();

  await page.keyboard.press('ControlOrMeta+f');
  const find = file.getByRole('textbox', { name: 'Find in file', exact: true });
  await find.fill('target');
  await expect(file.getByText('1 of 2', { exact: true })).toBeVisible();
  await app.codeViewFrame();
  await next.hover();
  const horizontalOffset = async () =>
    (await next.evaluate(fileMatchClearance)).scrollLeft;
  const beforeWheel = await horizontalOffset();
  await page.mouse.wheel(32, 0);
  await expect.poll(horizontalOffset).toBeGreaterThan(beforeWheel);
  const readingPosition = await horizontalOffset();
  await expect
    .poll(async () => {
      const { left, right } = await next.evaluate(fileMatchClearance);
      return Math.min(left, right);
    })
    .toBeGreaterThanOrEqual(5);

  await find.press('Enter');
  await expect(file.getByText('2 of 2', { exact: true })).toBeVisible();
  await app.codeViewFrame();
  await expect.poll(horizontalOffset).toBe(readingPosition);
});
