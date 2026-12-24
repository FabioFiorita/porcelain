import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { appRequest, expect, test } from './fixtures.ts';

test('the Settings menu opens Settings, which shows the app version and that the local build updates by reinstalling @macos', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  const page = await app.window();
  await expect(
    page
      .getByRole('navigation', { name: 'Projects and worktrees', exact: true })
      .getByRole('button', { name: 'Open project', exact: true }),
  ).toBeVisible();

  await app.clickMenu('open-settings');
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expect(settings).toBeVisible();
  await settings
    .getByRole('button', { name: 'Computers', exact: true })
    .click();
  await settings.getByRole('button', { name: /^Open This computer:/u }).click();
  const version = await app.electron.evaluate(({ app }) => app.getVersion());
  await expect(settings.getByText(version, { exact: true })).toBeVisible();
  await expect(
    settings.getByText(
      'This build updates by reinstalling; there is no update feed yet.',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    settings.getByRole('button', { name: 'Check for updates', exact: true }),
  ).not.toBeAttached();
  await settings.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(settings).toBeHidden();
  expect(app.errors).toEqual([]);
});

test('without a Vite server the menus offer full screen and zoom but no Reload or Developer Tools item @macos', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  await app.window();
  const menus = await app.menuRoles();
  const roles = menus.flat();
  expect(menus[3]).toEqual([
    'resetzoom',
    'zoomin',
    'zoomout',
    '',
    'togglefullscreen',
  ]);
  expect(roles).not.toContain('reload');
  expect(roles).not.toContain('forcereload');
  expect(roles).not.toContain('toggledevtools');
});

test('Close Tab closes tabs and Settings but never the window, and Reopen Closed Tab, Back and Forward return to a document', async ({
  desktop,
}) => {
  const files = ['first.txt', 'second.txt'];
  for (const file of files)
    await writeFile(join(desktop.repository, file), `${file}\n`);
  const app = await desktop.launch();
  const page = await app.window();
  await appRequest(page, 'POST', '/api/projects', { path: desktop.repository });
  await page.reload();
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  await expect(tab('Walkthrough')).toBeVisible();
  for (const file of files) {
    await page.keyboard.press('ControlOrMeta+p');
    await page
      .getByRole('combobox', { name: 'Find a file by name', exact: true })
      .fill(file);
    await page.getByRole('option', { name: file, exact: true }).click();
    await expect(tab(file)).toHaveAttribute('aria-selected', 'true');
  }

  await app.clickMenu('go-back');
  await expect(tab('first.txt')).toHaveAttribute('aria-selected', 'true');
  await app.clickMenu('go-forward');
  await expect(tab('second.txt')).toHaveAttribute('aria-selected', 'true');

  await app.clickMenu('open-settings');
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expect(settings).toBeVisible();
  await app.clickMenu('close-tab');
  await expect(settings).toBeHidden();
  await expect(tab('second.txt')).toBeVisible();

  await app.clickMenu('close-tab');
  await expect(tab('second.txt')).toBeHidden();
  await app.clickMenu('close-tab');
  await expect(tab('first.txt')).toBeHidden();
  await app.clickMenu('close-tab');
  await expect(tab('Walkthrough')).toHaveAttribute('aria-selected', 'true');
  await app.clickMenu('reopen-tab');
  await expect(tab('first.txt')).toHaveAttribute('aria-selected', 'true');
  expect(app.electron.windows()).toHaveLength(1);
  expect(app.errors).toEqual([]);
});
