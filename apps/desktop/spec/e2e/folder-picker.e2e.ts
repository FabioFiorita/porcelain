import { Schema } from 'effect';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readInventoryResponseSchema } from '@porcelain/contracts/projects';
import { appRequest, expect, test, type Page } from './fixtures.ts';

async function registered(page: Page): Promise<string[]> {
  return Schema.decodeUnknownSync(readInventoryResponseSchema)(
    await appRequest(page, 'GET', '/api/inventory'),
  ).projects.flatMap((project) =>
    project.worktrees.map((worktree) => worktree.path),
  );
}

function folderRequests(page: Page): string[] {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/projects/folders')
      requests.push(request.url());
  });
  return requests;
}

test('the Open Project menu opens the native folder sheet directly, and canceling it registers nothing', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  const page = await app.window();
  const browsing = folderRequests(page);
  await expect(
    page
      .getByRole('navigation', { name: 'Projects and worktrees', exact: true })
      .getByRole('button', { name: 'Open project', exact: true }),
  ).toBeVisible();
  expect(await registered(page)).toEqual([]);

  await app.holdPicker();
  await app.clickMenu('open-project');
  expect(await app.pickerRequest()).toEqual({
    ownerIsAppWindow: true,
    title: 'Open project',
    buttonLabel: 'Open project',
    defaultPath: desktop.repository,
    properties: ['openDirectory'],
  });
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await app.answerPicker({ canceled: true, filePaths: [] });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await registered(page)).toEqual([]);
  expect(browsing).toEqual([]);
  expect(app.errors).toEqual([]);
});

test('the Open Project menu leaves Settings alone while it is open, and works again once Settings closes', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  const page = await app.window();
  await expect(
    page
      .getByRole('navigation', { name: 'Projects and worktrees', exact: true })
      .getByRole('button', { name: 'Open project', exact: true }),
  ).toBeVisible();
  await app.holdPicker();
  await app.clickMenu('open-settings');
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expect(settings).toBeVisible();
  await app.clickMenu('open-project');
  await expect(settings).toBeVisible();

  await settings.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(settings).toBeHidden();
  await app.clickMenu('open-project');
  expect((await app.pickerRequest()).title).toBe('Open project');
  expect(await app.pickerPages()).toEqual(['/']);
  await app.answerPicker({ canceled: true, filePaths: [] });
  expect(app.errors).toEqual([]);
});

test('the Open project button opens the chosen Git repository through the native sheet, without folder browsing, and the app serves its history and live file changes', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  const page = await app.window();
  const browsing = folderRequests(page);
  await app.holdPicker();
  await page
    .getByRole('navigation', { name: 'Projects and worktrees', exact: true })
    .getByRole('button', { name: 'Open project', exact: true })
    .click();
  expect(await app.pickerRequest()).toEqual({
    ownerIsAppWindow: true,
    title: 'Open project',
    buttonLabel: 'Open project',
    defaultPath: desktop.repository,
    properties: ['openDirectory'],
  });
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await app.answerPicker({ canceled: false, filePaths: [desktop.repository] });
  await page.waitForURL((url) => url.pathname !== '/');
  const question = page.getByRole('dialog', {
    name: 'Who starts a Walkthrough for desktop-smoke?',
    exact: true,
  });
  await question.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(question).toHaveCount(0);
  const review = page.getByRole('tab', { name: 'Walkthrough', exact: true });
  await expect(review).toBeVisible();
  const project = page
    .getByRole('navigation', { name: 'Projects and worktrees', exact: true })
    .getByRole('button', { name: /, desktop-smoke,.*Main worktree/ });
  await expect(project).toBeVisible();
  await expect(project).toHaveAttribute('aria-current', 'page');
  expect(await registered(page)).toEqual([desktop.repository]);
  expect(browsing).toEqual([]);
  await page.reload();
  await expect(review).toBeVisible();
  await expect(project).toBeVisible();
  await expect(project).toHaveAttribute('aria-current', 'page');
  const reviewToggle = page.getByRole('button', {
    name: 'Side panel',
    exact: true,
  });
  const rail = page.getByRole('navigation', {
    name: 'Side panel',
    exact: true,
  });
  await expect(reviewToggle.or(rail).first()).toBeVisible();
  const sheet = await reviewToggle.isVisible();
  const openView = (name: string) =>
    sheet
      ? page.getByRole('tab', { name, exact: true }).click()
      : rail.getByRole('button', { name, exact: true }).click();
  if (sheet) await reviewToggle.click();
  await openView('History');
  await expect(
    page
      .getByLabel('Commits', { exact: true })
      .getByRole('button', { name: 'Create smoke project', exact: false }),
  ).toBeVisible();
  await openView('Files');
  await page
    .getByRole('treeitem', { name: 'README.md', exact: true })
    .click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Open', exact: true }).click();
  await expect(page.getByText('Desktop smoke', { exact: true })).toBeVisible();
  await writeFile(
    join(desktop.repository, 'README.md'),
    '# Desktop smoke\n\nUpdated on disk through the desktop server.\n',
  );
  await expect(
    page.getByText('Updated on disk through the desktop server.', {
      exact: true,
    }),
  ).toBeVisible();
  expect(app.errors).toEqual([]);
});
