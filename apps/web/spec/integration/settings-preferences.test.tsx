import { expect, test } from './fixtures.tsx';

test('reopening Changes & Git keeps its values without checking update permissions', async ({
  render,
  server,
  fetchGate,
}) => {
  const held = fetchGate.holdNextReviewGitSettings();
  const page = await render.preferences();
  const specs = page.getByRole('switch', {
    name: 'Supporting files',
    exact: true,
  });
  await expect.element(specs).toBeEnabled();
  await page.getByRole('tab', { name: 'Rebase', exact: true }).click();
  await expect
    .poll(() => server.reviewGitSettings())
    .toMatchObject({ settings: { pullStrategy: 'rebase' } });
  await page
    .getByRole('button', { name: 'Hide preferences', exact: true })
    .click();
  await expect.element(specs).not.toBeInTheDocument();
  const checks = await server.serviceUpdateReads();
  held.arm();
  try {
    await page
      .getByRole('button', { name: 'Show preferences', exact: true })
      .click();
    await held.requested;
    await expect
      .element(page.getByRole('tab', { name: 'Rebase', exact: true }))
      .toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => server.serviceUpdateReads()).toBe(checks);
    held.release();
    await held.finished;
    await expect.element(specs).toBeEnabled();
    await expect.poll(() => server.serviceUpdateReads()).toBe(checks);
  } finally {
    held.release();
  }
});

test('a new computer starts with editable defaults that keep remote branches', async ({
  render,
  server,
}) => {
  const page = await render.preferences();
  const remote = page.getByRole('switch', {
    name: 'Delete remote branch',
    exact: true,
  });
  const worktree = page.getByRole('switch', {
    name: 'Delete local worktree',
    exact: true,
  });
  const merge = page.getByRole('tab', { name: 'Merge', exact: true });
  await expect.element(remote).toBeEnabled();
  await expect.element(remote).not.toBeChecked();
  await expect.element(worktree).toBeChecked();
  await expect.element(merge).toHaveAttribute('aria-selected', 'true');
  await worktree.click();
  await expect.element(worktree).not.toBeChecked();
  await expect
    .poll(() => server.reviewGitSettings())
    .toEqual({
      revision: 1,
      settings: {
        pullStrategy: 'merge',
        collapseSpecs: true,
        archiveDeleteWorktree: false,
        archiveDeleteLocalBranch: true,
        archiveDeleteRemoteBranch: false,
      },
    });
});
