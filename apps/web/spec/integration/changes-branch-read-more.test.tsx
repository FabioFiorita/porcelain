import { expect, test } from './fixtures.tsx';

test('reading more of a long branch keeps its diffs during loading and after a new commit', async ({
  render,
  fetchGate,
  repo,
  server,
  reviewLayout,
}) => {
  await repo.branch('feature');
  await repo.switch('feature');
  for (let index = 0; index < 26; index += 1)
    await repo.write(
      `notes-${String(index).padStart(2, '0')}.md`,
      `note ${index}\n`,
    );
  await repo.commit('Add many notes');
  await expect
    .poll(async () => (await server.branchChanges()).files.length)
    .toBe(27);
  const gate = fetchGate.holdNextPost('/branch-changes/diffs');
  const refresh = fetchGate.holdNextPost('/branch-changes/diffs');
  await repo.write('pending.txt', 'Not committed\n');
  const workspace = await render.workspace();

  await workspace
    .getByRole('button', { name: 'Side panel', exact: true })
    .click();
  await workspace
    .getByRole('complementary', { name: 'Review sidebar', exact: true })
    .getByRole('tab', { name: 'Changes', exact: true })
    .click();
  await workspace
    .getByRole('complementary', { name: 'Review sidebar', exact: true })
    .getByRole('tab', { name: 'Branch', exact: true })
    .click();
  await expect
    .element(
      workspace.getByRole('button', {
        name: 'notes-00.md · added',
        exact: true,
      }),
    )
    .toHaveAccessibleDescription('Added · Not reviewed');
  await workspace.getByRole('button', { name: /^All branch changes/u }).click();
  await expect
    .element(
      workspace
        .getByRole('region', { name: 'Code content', exact: true })
        .getByText('A change to review.', { exact: true }),
    )
    .toBeVisible();

  const readMore = workspace.getByRole('button', {
    name: 'Read 2 more of 27',
    exact: true,
  });
  gate.arm();
  await readMore.click();
  await gate.requested;
  await expect.element(readMore).toHaveAttribute('aria-busy', 'true');
  await expect
    .element(
      workspace
        .getByRole('region', { name: 'Code content', exact: true })
        .getByText('A change to review.', { exact: true }),
    )
    .toBeVisible();
  gate.release();
  await expect
    .element(
      workspace.getByRole('button', { name: 'Read 2 more of 27', exact: true }),
    )
    .not.toBeInTheDocument();
  await expect
    .element(
      workspace.getByText('Some patches could not be read.', { exact: true }),
    )
    .not.toBeInTheDocument();
  await expect
    .element(
      workspace
        .getByRole('region', { name: 'Code content', exact: true })
        .getByText('A change to review.', { exact: true }),
    )
    .toBeVisible();
  const code = workspace.getByRole('region', {
    name: 'Code content',
    exact: true,
  });
  reviewLayout.scrollCodeTo(code, 1_000_000);
  await expect
    .element(
      workspace
        .getByRole('tabpanel', { name: 'All branch changes', exact: true })
        .getByText('note 25', { exact: true }),
    )
    .toBeVisible();
  await workspace
    .getByRole('tabpanel', { name: 'All branch changes', exact: true })
    .getByText('note 25', { exact: true })
    .click();
  await workspace
    .getByRole('tab', { name: 'Walkthrough', exact: true })
    .click();
  await workspace
    .getByRole('button', { name: 'Open document list', exact: true })
    .click();
  await workspace
    .getByRole('menuitemradio', { name: 'All branch changes', exact: true })
    .click();
  await expect
    .element(
      workspace
        .getByRole('tabpanel', { name: 'All branch changes', exact: true })
        .getByText('note 25', { exact: true }),
    )
    .toBeVisible();
  await expect
    .element(
      workspace.getByText(
        'Uncommitted changes are not part of the branch review. Review them under Uncommitted.',
        { exact: true },
      ),
    )
    .toBeInTheDocument();
  const contentPosition = reviewLayout.codeOffset(
    code,
    workspace
      .getByRole('tabpanel', { name: 'All branch changes', exact: true })
      .getByText('note 25', { exact: true }),
  );
  const height = reviewLayout.codeScrollHeight(code);
  refresh.arm();

  await repo.remove('pending.txt');
  await repo.write('zz-after-reading-more.md', 'Added after reading more\n');
  await repo.commit('Add another file after reading more');
  await refresh.requested;
  refresh.release();
  await expect
    .poll(async () => (await server.branchChanges()).files.length)
    .toBe(28);
  await expect
    .element(
      workspace
        .getByRole('tabpanel', { name: 'All branch changes', exact: true })
        .getByText('Added after reading more', { exact: true }),
    )
    .toBeVisible();
  await expect
    .element(
      workspace.getByRole('button', {
        name: /^Read \d+ more of \d+$/u,
      }),
    )
    .not.toBeInTheDocument();
  await expect
    .poll(() => reviewLayout.codeScrollHeight(code))
    .toBeGreaterThan(height);
  await expect
    .element(
      workspace.getByText(
        'Uncommitted changes are not part of the branch review. Review them under Uncommitted.',
        { exact: true },
      ),
    )
    .not.toBeInTheDocument();
  await expect
    .poll(() =>
      reviewLayout.codeOffset(
        code,
        workspace
          .getByRole('tabpanel', { name: 'All branch changes', exact: true })
          .getByText('note 25', { exact: true }),
      ),
    )
    .toBe(contentPosition);
  reviewLayout.scrollCodeTo(code, 1_000_000);
  await expect
    .element(
      workspace
        .getByRole('tabpanel', { name: 'All branch changes', exact: true })
        .getByText('Added after reading more', { exact: true }),
    )
    .toBeVisible();
});
