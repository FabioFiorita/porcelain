import { expect, test } from './fixtures.ts';

test('reopening Changes shows the branch file under review on a narrow screen', async ({
  pairedPage: page,
  app,
  repo,
  server,
}) => {
  await page.setViewportSize({ width: 414, height: 896 });
  await repo.branch('invoice-export');
  await repo.switch('invoice-export');
  for (let file = 1; file <= 38; file += 1) {
    const number = String(file).padStart(2, '0');
    await repo.write(
      `ledger-country-${number}.txt`,
      `Invoice schema ${number}\n`,
    );
  }
  await repo.commit('Add invoice schemas');
  await expect.poll(async () => (await server.branchChanges()).commits).toBe(1);

  const workspace = app.address().path;
  await app.open(`${workspace}?surface=changes&scope=branch`);
  const openChanges = page.getByRole('button', {
    name: 'Side panel',
    exact: true,
  });
  const sheet = page.getByRole('dialog', {
    name: 'Worktree review',
    exact: true,
  });
  await openChanges.click();
  const lastFile = sheet.getByRole('button', {
    name: 'ledger-country-38.txt · added',
    exact: true,
  });
  await lastFile.click();
  await expect(sheet).toBeHidden();
  const reviewed = page.getByRole('button', { name: 'Reviewed', exact: true });
  await reviewed.click();
  await expect(reviewed).toHaveAttribute('aria-pressed', 'true');

  await openChanges.click();
  await expect(lastFile).toHaveAttribute('aria-pressed', 'true');
  await expect(lastFile).toBeInViewport();
});
