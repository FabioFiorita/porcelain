import { page as browserPage } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';

test('a folder that is not a Git repository cannot be opened by browsing', async ({
  render,
  projectHome,
  server,
}) => {
  await browserPage.viewport(1280, 896);
  try {
    const registered = async () =>
      (await server.inventory()).projects.flatMap((project) =>
        project.worktrees.map((worktree) => worktree.path),
      );
    const plain = await projectHome.folder('plain');
    const app = await render.route('/');
    const page = app.page;
    await page
      .getByRole('button', { name: 'Open project', exact: true })
      .click();
    const dialog = page.getByRole('dialog', {
      name: 'Open project',
      exact: true,
    });
    await dialog.getByRole('button', { name: 'plain', exact: true }).click();
    await expect
      .element(dialog.getByText('No subfolders.', { exact: true }))
      .toBeVisible();
    await expect
      .element(
        dialog.getByText('Pick a folder that is a Git repository.', {
          exact: true,
        }),
      )
      .toBeVisible();
    await expect
      .element(
        dialog.getByRole('button', { name: 'Open repository', exact: true }),
      )
      .toBeDisabled();
    await expect.poll(registered).not.toContain(plain);
  } finally {
    await browserPage.viewport(414, 896);
  }
});

test('opening a new project from the phone sidebar registers only that repository and closes the sidebar on its review', async ({
  render,
  projectHome,
  server,
}) => {
  const path = await projectHome.repository('fresh-repo');
  const sibling = await projectHome.repository('unselected');
  const registered = async () =>
    (await server.inventory()).projects.flatMap((project) =>
      project.worktrees.map((worktree) => worktree.path),
    );
  const app = await render.route('/');
  const page = app.page;
  await page
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();
  await page.getByRole('button', { name: 'Open project', exact: true }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Open project',
    exact: true,
  });
  await dialog.getByRole('button', { name: 'fresh-repo', exact: true }).click();
  await dialog
    .getByRole('button', { name: 'Open repository', exact: true })
    .click();
  await expect.poll(registered).toContain(path);
  await expect.poll(registered).not.toContain(sibling);
  await expect.element(dialog).not.toBeInTheDocument();
  await expect
    .element(page.getByRole('dialog', { name: 'Sidebar', exact: true }))
    .not.toBeInTheDocument();
  const question = page.getByRole('dialog', {
    name: 'Who starts a Walkthrough for fresh-repo?',
    exact: true,
  });
  await expect
    .element(question.getByRole('radio', { name: 'Manual', exact: true }))
    .toBeChecked();
  await question.getByRole('radio', { name: 'Automatic', exact: true }).click();
  await question.getByRole('button', { name: 'Save', exact: true }).click();
  await expect
    .poll(
      async () =>
        (await server.inventory()).projects.find(
          (project) => project.name === 'fresh-repo',
        )?.walkthroughSettings?.mode,
    )
    .toBe('automatic');
  await expect.element(question).not.toBeInTheDocument();
  await expect
    .element(page.getByRole('tab', { name: 'Walkthrough', exact: true }))
    .toBeVisible();
});
