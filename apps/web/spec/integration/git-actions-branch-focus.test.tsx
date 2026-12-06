import { expect, test } from './fixtures.tsx';

test('with changes to commit, the Git menu offers Commit at once and adds the rows that depend on the branch status together, so no row moves under the pointer', async ({
  render,
  fetchGate,
}) => {
  const held = fetchGate.holdNextGitStatusRead();
  const page = await render.workspace();
  held.arm();
  await page.getByRole('button', { name: 'Git actions', exact: true }).click();
  const menu = page.getByRole('menu');
  await expect.poll(() => held.held()).toBe(true);
  await expect
    .element(
      menu.getByRole('status', { name: 'Reading Git status', exact: true }),
    )
    .toBeVisible();
  await expect
    .element(menu.getByRole('menuitem', { name: 'Commit…', exact: true }))
    .toBeVisible();
  await expect
    .element(menu.getByRole('menuitem', { name: /^Push/ }))
    .not.toBeInTheDocument();
  await expect
    .element(menu.getByRole('menuitem', { name: /^Stash changes/ }))
    .not.toBeInTheDocument();
  held.release();
  await expect
    .element(menu.getByRole('menuitem', { name: /^Stash changes/ }))
    .toBeVisible();
  await expect
    .element(menu.getByRole('menuitem', { name: /^Pop stash/ }))
    .toHaveTextContent('Pop stashNo stash is available.');
  await expect
    .element(menu.getByRole('menuitem', { name: 'Push', exact: true }))
    .toBeVisible();
  await expect.element(menu.getByRole('status')).not.toBeInTheDocument();
});
