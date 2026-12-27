import { userEvent } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';

test('returning from Settings restores the focused side pane for tab shortcuts', async ({
  render,
  server,
  repo,
}) => {
  const project = await server.project();
  const worktree = project.worktrees.find((entry) => entry.main);
  if (!worktree) throw new Error('The fixture has no main worktree');
  const route = await render.route(`/${project.id}/${worktree.id}`);
  const workspace = route.page;
  await userEvent.keyboard('{Alt>}1{/Alt}');
  await workspace
    .getByRole('treeitem', { name: repo.readme.path, exact: true })
    .click({ button: 'right' });
  await workspace.getByRole('menuitem', { name: /Open to the side/ }).click();
  const right = workspace.getByRole('region', {
    name: 'Right pane',
    exact: true,
  });
  await expect.element(right).toHaveAttribute('data-focused', 'true');
  const destination = route.location();
  await route.navigate('/settings/general');
  await expect
    .element(workspace.getByRole('dialog', { name: 'Settings', exact: true }))
    .toBeVisible();
  await route.navigate(destination);
  await expect.element(right).toHaveAttribute('data-focused', 'true');
  await userEvent.keyboard('{Alt>}w{/Alt}');
  await expect.element(right).not.toBeInTheDocument();
  await expect
    .element(workspace.getByRole('tab', { name: 'Walkthrough', exact: true }))
    .toBeVisible();
});

test('split tabs register their shortcuts once and Alt+W closes the focused pane alone', async ({
  workspace,
  repo,
  tabShortcuts,
}) => {
  const path = repo.readme.path;
  const tab = new RegExp(path);
  await workspace
    .getByRole('button', { name: 'Side panel', exact: true })
    .click();
  await workspace.getByRole('tab', { name: 'Files', exact: true }).click();
  await workspace
    .getByRole('treeitem', { name: path, exact: true })
    .click({ button: 'right' });
  await workspace
    .getByRole('menuitem', { name: 'Open file', exact: true })
    .click();
  await workspace
    .getByRole('tab', { name: tab, exact: true })
    .click({ button: 'right' });
  await workspace.getByRole('menuitem', { name: /Open to the side/ }).click();
  const left = workspace.getByRole('region', {
    name: 'Left pane',
    exact: true,
  });
  const right = workspace.getByRole('region', {
    name: 'Right pane',
    exact: true,
  });
  await expect
    .element(left.getByRole('tab', { name: tab, exact: true }))
    .toBeVisible();
  await right.getByRole('tab', { name: tab, exact: true }).click();
  await expect(tabShortcuts.registerDuplicate()).rejects.toThrow(
    new Error(
      "'Alt+W' is already registered. Use conflictBehavior: 'replace' to replace the existing handler, or conflictBehavior: 'allow' to allow multiple registrations.",
    ),
  );
  await expect
    .poll(() => tabShortcuts.registered())
    .toEqual([
      ['Alt+ArrowLeft', 'error'],
      ['Alt+ArrowRight', 'error'],
      ['Alt+W', 'error'],
      ['Alt+\\', 'error'],
    ]);

  await userEvent.keyboard('{Alt>}w{/Alt}');
  await expect.element(right).not.toBeInTheDocument();
  await expect
    .element(workspace.getByRole('tab', { name: tab, exact: true }))
    .toBeVisible();
});
