import { closeSettings } from '../kit/settings.ts';
import { expect, test } from './fixtures.ts';

test('Supporting files lists code first and groups the rest by section only while the setting is on', async ({
  page,
  pairedPage,
  repo,
  server,
}) => {
  await repo.write('search.spec.ts', 'export const spec = true;\n');
  await repo.write('search.ts', 'export const search = true;\n');
  const sidebar = pairedPage.getByRole('complementary', {
    name: 'Review sidebar',
    exact: true,
  });
  const rows = sidebar.getByRole('button', {
    name: /^(README\.md|search\.spec\.ts|search\.ts)( · .+)?$/,
  });
  await pairedPage
    .getByRole('button', { name: 'Side panel', exact: true })
    .click();
  await sidebar.getByRole('tab', { name: 'Changes', exact: true }).click();
  for (const [index, name] of [
    /^README\.md/,
    /^search\.spec\.ts/,
    /^search\.ts/,
  ].entries())
    await expect(rows.nth(index)).toHaveAccessibleName(name);

  await expect(
    pairedPage.getByText('Supporting files · 2 files', { exact: true }),
  ).not.toBeVisible();
  await page.keyboard.press('Escape');
  await pairedPage
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();
  await pairedPage
    .getByRole('button', { name: 'Settings', exact: true })
    .click();
  const settings = pairedPage.getByRole('dialog', {
    name: 'Settings',
    exact: true,
  });
  await settings
    .getByRole('button', { name: 'Changes & Git', exact: true })
    .click();
  const supportingFiles = settings.getByRole('switch', {
    name: 'Supporting files',
    exact: true,
  });
  await expect(supportingFiles).toBeDisabled();
  await settings
    .getByRole('button', {
      name: 'Use these settings for this computer',
      exact: true,
    })
    .click();
  await expect(supportingFiles).toBeEnabled();
  await supportingFiles.click();
  await expect(supportingFiles).toBeChecked();
  await expect
    .poll(() => server.reviewGitSettings())
    .toMatchObject({ kind: 'configured', settings: { collapseSpecs: true } });
  await closeSettings(settings.page());

  await pairedPage
    .getByRole('button', { name: 'Side panel', exact: true })
    .click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toHaveAccessibleName(/^search\.ts/);
  await sidebar
    .getByText('Supporting files · 2 files', { exact: true })
    .click();
  for (const name of ['Tests · 1 file', 'Docs · 1 file'])
    await expect(
      sidebar.getByRole('button', { name, exact: true }),
    ).toHaveAttribute('aria-expanded', 'true');
  await expect(
    pairedPage.getByRole('button', {
      name: 'Open all supporting files',
      exact: true,
    }),
  ).toBeVisible();
  await expect(rows.nth(1)).toHaveAccessibleName(/^search\.spec\.ts/);
  await expect(rows.nth(2)).toHaveAccessibleName(/^README\.md/);
  await pairedPage
    .getByRole('button', { name: 'Open all supporting files', exact: true })
    .click();
  await expect(
    pairedPage.getByRole('heading', {
      name: '2 uncommitted supporting files',
      exact: true,
    }),
  ).toBeVisible();
  await pairedPage
    .getByRole('button', { name: /^File review actions:/ })
    .click();
  await pairedPage
    .getByRole('button', { name: 'Mark all 2 files reviewed', exact: true })
    .click();
  await expect
    .poll(async () =>
      (await server.reviewedFiles()).marks.map((mark) => mark.path).sort(),
    )
    .toEqual(['README.md', 'search.spec.ts']);
});
