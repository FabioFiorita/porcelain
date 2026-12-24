import { closeSettings, savedPreferences } from '../kit/settings.ts';
import {
  liveAddressOf,
  updateFeed,
  type UpdateFixture,
} from '../kit/desktop-updates.ts';
import { expect, test, type Page } from './fixtures.ts';

declare const window: { updateFixture: UpdateFixture };

const notified = (page: Page) =>
  page.evaluate(() => window.updateFixture.ready);

async function turnNotification(page: Page, on: boolean) {
  await page
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const choice = page.getByRole('switch', {
    name: 'When a Walkthrough is ready',
    exact: true,
  });
  await expect(choice).toBeChecked({ checked: !on });
  await choice.click();
  await expect
    .poll(() => savedPreferences(page))
    .toMatchObject({ notifyWalkthroughReady: on });
  await closeSettings(page);
}

test('a Walkthrough that becomes ready asks the Mac app for a notification only while the setting is on', async ({
  pairedPage: page,
  app,
  repo,
  server,
  codingTool,
}) => {
  await codingTool.install();
  await updateFeed(page, false, liveAddressOf(page.url()));
  await repo.write('notes.md', 'Notes for the Walkthrough.\n');
  await app.reload();
  const project = (await server.inventory()).projects[0];
  const main = project?.worktrees.find((worktree) => worktree.main);
  if (!project || !main) throw new Error('Missing fixture project');

  await turnNotification(page, false);
  await page
    .getByRole('button', { name: 'Write walkthrough', exact: true })
    .click();
  await expect(
    page.getByRole('heading', {
      name: 'Teach the sample to explain itself',
      exact: true,
    }),
  ).toBeVisible({ timeout: 20_000 });
  await repo.write('notes.md', 'More notes for the Walkthrough.\n');
  const update = page.getByRole('button', {
    name: 'Update walkthrough',
    exact: true,
  });
  await expect(update).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => notified(page)).toEqual([]);

  await turnNotification(page, true);
  await update.click();
  await expect
    .poll(() => notified(page), { timeout: 20_000 })
    .toEqual([`/${project.id}/${main.id}?entry=review`]);
});
