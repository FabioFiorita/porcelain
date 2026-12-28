import { keepManualWalkthroughs } from '../kit/open-project.ts';
import { expect, test } from './fixtures.ts';

test('opening a repository with a linked worktree from the empty workspace after a reload shows the worktree it opened, leaving no empty workspace to go back to', async ({
  app,
  repo,
  server,
}) => {
  const opened = await app.open(await app.link('this'));
  const sample = await server.project();
  const computer = (await server.inventory()).environment.name;
  const main = sample.worktrees.find((worktree) => worktree.main) ?? {
    id: '',
    path: '',
  };

  await opened
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();
  await opened
    .getByRole('button', {
      name: `Project actions: ${sample.name} · ${computer}`,
      exact: true,
    })
    .click();
  await opened
    .getByRole('menuitem', { name: 'Remove from Porcelain', exact: true })
    .click();
  await opened
    .getByRole('alertdialog', {
      name: `Remove ${sample.name} from Porcelain?`,
      exact: true,
    })
    .getByRole('button', { name: 'Remove from Porcelain', exact: true })
    .click();
  await expect(
    opened.getByText('No projects yet', { exact: true }),
  ).toBeVisible();
  await expect.poll(() => app.address().path).toBe('/');
  await app.reload();
  await expect(
    opened.getByText('Worktree not found', { exact: true }),
  ).toBeVisible();

  await repo.worktree('linked');
  await opened
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();
  await opened
    .getByRole('button', { name: 'Open project', exact: true })
    .click();
  const dialog = opened.getByRole('dialog', {
    name: 'Open project',
    exact: true,
  });
  await expect(
    dialog.getByRole('navigation', { name: 'Folder path', exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole('navigation', { name: 'Folder path', exact: true })
    .getByRole('button', { name: '/', exact: true })
    .click();
  for (const name of main.path.split('/').filter(Boolean))
    await dialog
      .getByLabel('Folders', { exact: true })
      .getByRole('button', { name, exact: true })
      .click();
  await dialog
    .getByRole('button', {
      name: 'Open repository',
      exact: true,
    })
    .click();
  await expect(dialog).not.toBeAttached();
  await keepManualWalkthroughs(opened, sample.name);
  await expect(
    opened.getByRole('dialog', { name: 'Sidebar', exact: true }),
  ).not.toBeAttached();
  await opened
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();

  const reopened = async () =>
    (await server.inventory()).projects.find((project) =>
      project.worktrees.some((worktree) => worktree.path === main.path),
    );
  await expect.poll(async () => (await reopened())?.worktrees.length).toBe(2);
  const project = await reopened();
  const shown = `/${project?.id ?? ''}/${project?.worktrees.find((worktree) => worktree.main)?.id ?? ''}`;
  await expect.poll(() => app.address().path).toBe(shown);
  await expect
    .poll(() => new URLSearchParams(app.address().query).get('entry'))
    .toBe('review');

  await expect(opened.getByRole('button', { name: /Current/ })).toBeVisible();
  await opened.keyboard.press('Escape');
  await expect.poll(() => app.visited()).toEqual([shown]);
});
