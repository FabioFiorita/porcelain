import { expect, test } from './fixtures.tsx';

test('reopening configured preferences retains values without checking update permissions again', async ({
  render,
  server,
  fetchGate,
}) => {
  const held = fetchGate.holdNextReviewGitSettings();
  const page = await render.preferences();
  await page
    .getByRole('button', {
      name: 'Use these settings for this computer',
      exact: true,
    })
    .click();
  const specs = page.getByRole('switch', {
    name: 'Supporting files',
    exact: true,
  });
  await expect.element(specs).toBeEnabled();
  await page.getByRole('tab', { name: 'Rebase', exact: true }).click();
  await expect
    .poll(() => server.reviewGitSettings())
    .toMatchObject({
      kind: 'configured',
      settings: { pullStrategy: 'rebase' },
    });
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

test('fresh archive preferences keep remote branches and require explicit initialization', async ({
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
  await expect.element(remote).toBeDisabled();
  await expect.element(remote).not.toBeChecked();
  await expect.element(worktree).toBeDisabled();
  await expect.element(worktree).toBeChecked();
  await expect.element(merge).toBeDisabled();
  await expect.element(merge).toHaveAttribute('aria-selected', 'true');
  await expect
    .element(
      page.getByText(
        /Supporting files, the Git settings and the archive deletions are shared by every device connected to this computer\. They show this device’s preferences or the defaults/,
      ),
    )
    .toBeVisible();
  await expect
    .element(
      page.getByRole('link', { name: 'Review archive deletions', exact: true }),
    )
    .toHaveAttribute('href', '/settings/git#archive-settings');
  const archive = page.getByRole('group', {
    name: 'When archiving',
    exact: true,
  });
  await expect.element(archive).toHaveAttribute('id', 'archive-settings');
  await expect.element(archive.getByText('Off', { exact: true })).toBeVisible();
  await expect
    .element(
      archive.getByText(
        'Archive asks you to confirm these deletions before running them.',
        { exact: true },
      ),
    )
    .toBeVisible();
  await page
    .getByRole('button', {
      name: 'Use these settings for this computer',
      exact: true,
    })
    .click();
  await expect.element(remote).toBeEnabled();
  await expect.element(remote).not.toBeChecked();
  await expect
    .poll(() => server.reviewGitSettings())
    .toMatchObject({
      kind: 'configured',
      settings: {
        archiveDeleteRemoteBranch: false,
        archiveDeleteWorktree: true,
        pullStrategy: 'merge',
      },
    });
});
