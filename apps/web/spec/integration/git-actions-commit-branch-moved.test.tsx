import { expect, test } from './fixtures.tsx';

const moved = 'journey-moved';

test('a commit is refused when the worktree switched branch after the dialog opened, even on the same commit', async ({
  workspace,
  repo,
  server,
}) => {
  const newest = (await server.commits()).commits[0]?.subject;
  await workspace.getByRole('button', { name: 'Commit', exact: true }).click();
  const dialog = workspace.getByRole('dialog', {
    name: 'Commit changes',
    exact: true,
  });
  await expect
    .element(dialog.getByText(repo.initialBranch, { exact: true }))
    .toBeVisible();

  await repo.branch(moved);
  await repo.switch(moved);
  await expect.element(dialog.getByText(moved, { exact: true })).toBeVisible();
  await dialog
    .getByRole('textbox', { name: 'Message', exact: true })
    .fill('Moved commit');
  await dialog
    .getByRole('button', { name: 'Commit selected files', exact: true })
    .click();
  await expect
    .element(dialog.getByRole('alert'))
    .toMatchTextContent(
      `This worktree switched to ${moved} after you looked at it.`,
    );
  await expect
    .poll(async () => (await server.commits()).commits[0]?.subject)
    .toBe(newest);
  await expect
    .poll(async () => (await server.gitStatus()).branch?.name)
    .toBe(moved);
});
