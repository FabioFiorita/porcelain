import { userEvent } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';

test('a split has controls in each pane, one Git button, and closes with its last side tab', async ({
  workspace,
  repo,
}) => {
  const path = repo.readme.path;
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
  await userEvent.keyboard('{Alt>}\\{/Alt}');
  const left = workspace.getByRole('region', {
    name: 'Left pane',
    exact: true,
  });
  const right = workspace.getByRole('region', {
    name: 'Right pane',
    exact: true,
  });
  for (const pane of [left, right]) {
    const controls = pane.getByRole('toolbar', {
      name: 'Document controls',
      exact: true,
    });
    await expect
      .element(controls.getByRole('button', { name: 'Comment', exact: true }))
      .not.toBeInTheDocument();
    await expect
      .element(controls.getByRole('button', { name: 'Timeline', exact: true }))
      .toBeVisible();
  }
  await expect
    .element(left.getByRole('button', { name: 'Git actions', exact: true }))
    .not.toBeInTheDocument();
  await expect
    .element(right.getByRole('button', { name: 'Git actions', exact: true }))
    .toBeVisible();
  await userEvent.keyboard('{Alt>}w{/Alt}');
  await expect.element(right).not.toBeInTheDocument();
  await expect
    .element(
      workspace.getByRole('tablist', { name: 'Open documents', exact: true }),
    )
    .toBeVisible();
});
