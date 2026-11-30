import { expect, test } from './fixtures.ts';
import { projectFixture } from '../kit/project-fixture.ts';

const faults = [
  [
    'replacement',
    'This folder contains a different repository identity. Reconnect it only if you replaced or restored this repository.',
  ],
  ['missing', 'The repository folder is missing.'],
  ['denied', 'Porcelain cannot read this repository because access is denied.'],
  ['corrupt', 'Git could not read this repository.'],
] as const;

for (const width of [1440, 414]) {
  for (const colorScheme of ['light', 'dark'] as const) {
    for (const [fault, message] of faults) {
      test(`unavailable ${fault} project actions fit and reloading recovers at ${width}px in ${colorScheme}`, async ({
        page,
        server,
        app,
      }) => {
        await page.setViewportSize({ width, height: 896 });
        await page.emulateMedia({ colorScheme });
        const {
          environment,
          projects: [project],
        } = await server.inventory();
        if (!project) throw new Error('The isolated server has no project.');
        const main = project.worktrees.find((worktree) => worktree.main)?.path;
        if (!main) throw new Error('Missing main checkout');
        const fixture = await projectFixture(main);
        await app.open(`/${project.id}/unselected-worktree`);
        await expect(
          page.getByRole('heading', {
            name: 'This browser is not paired',
            exact: true,
          }),
        ).toBeVisible();
        await app.open(await app.link('this'));
        await expect(
          page.getByText('Worktree not found', { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole('link', {
            name: 'Open available worktree',
            exact: true,
          }),
        ).toBeVisible();
        const actionsButton = page.getByRole('button', {
          name: `Project actions: ${project.name} · ${environment.name}`,
          exact: true,
        });
        try {
          await fixture.unavailable(fault);
          await app.reload();
          const toggle = page.getByRole('button', {
            name: 'Toggle Sidebar',
            exact: true,
          });
          await expect(toggle).toBeVisible();
          if ((await toggle.getAttribute('aria-expanded')) === 'false')
            await toggle.click();
          await actionsButton.click();
          const actions = page.getByRole('menu').filter({
            has: page.getByRole('menuitem', {
              name: 'Remove from Porcelain',
              exact: true,
            }),
          });
          await expect(
            actions.getByText(message, { exact: true }),
          ).toBeVisible();
          await expect
            .poll(() =>
              actions.evaluate((node, viewportWidth) => {
                const bounds = node.getBoundingClientRect();
                return bounds.left >= 0 && bounds.right <= viewportWidth;
              }, width),
            )
            .toBe(true);
          await expect(
            page.getByRole('menuitem', {
              name: 'Remove from Porcelain',
              exact: true,
            }),
          ).toBeVisible();
          await fixture.restore();
          await page.keyboard.press('Escape');
          await app.reload();
          if ((await toggle.getAttribute('aria-expanded')) === 'false')
            await toggle.click();
          await actionsButton.click();
          await expect(
            actions.getByText(message, { exact: true }),
          ).not.toBeAttached();
          await expect(
            page.getByRole('menuitem', { name: 'Rename project', exact: true }),
          ).toBeVisible();
          await expect
            .poll(async () => (await server.project()).available)
            .toBe(true);
        } finally {
          await fixture.restore();
        }
      });
    }
  }
}
