import { page } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';

test('a file timeline keeps its selection and reading position after returning from a commit', async ({
  render,
  repo,
  reviewLayout,
}) => {
  await page.viewport(414, 600);
  try {
    for (let index = 1; index <= 12; index += 1) {
      await repo.write('notes.txt', `Note ${index}\n`);
      await repo.commit(`Timeline note ${index}`);
    }
    const workspace = await render.workspace();
    await workspace
      .getByRole('button', { name: 'Side panel', exact: true })
      .click();
    await workspace.getByRole('tab', { name: 'Files', exact: true }).click();
    await workspace
      .getByRole('treeitem', { name: 'notes.txt', exact: true })
      .click({ button: 'right' });
    await workspace
      .getByRole('menuitem', { name: 'Show timeline', exact: true })
      .click();
    await expect
      .element(
        workspace.getByRole('dialog', { name: 'Worktree review', exact: true }),
      )
      .not.toBeInTheDocument();
    const timeline = workspace.getByRole('list', {
      name: 'Timeline of notes.txt',
      exact: true,
    });
    await expect.element(timeline.getByRole('listitem')).toHaveLength(13);
    const viewport = workspace.getByRole('region', {
      name: 'Timeline reading area',
      exact: true,
    });
    reviewLayout.scrollToEnd(viewport);
    await expect
      .poll(() => reviewLayout.scrollTop(viewport))
      .toBeGreaterThan(0);
    const position = reviewLayout.scrollTop(viewport);
    const oldest = timeline.getByRole('button', { name: /^Timeline note 1 /u });
    await oldest.click();
    await expect
      .element(
        workspace.getByRole('heading', {
          name: 'Timeline note 1',
          exact: true,
        }),
      )
      .toBeVisible();
    await workspace
      .getByRole('tab', { name: 'Timeline of notes.txt', exact: true })
      .click();
    await expect.element(timeline.getByRole('listitem')).toHaveLength(13);
    await expect.element(oldest).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => reviewLayout.scrollTop(viewport)).toBe(position);
  } finally {
    await page.viewport(414, 896);
  }
});

test('the timeline of a renamed file lists its commits across the rename and opens the diff of one', async ({
  workspace,
  repo,
  server,
}) => {
  const readme = repo.readme.path;
  const guide = 'guide.md';
  const explained = 'Explain the change to review';
  const moved = 'Move the readme to the guide';
  await repo.commit(explained);
  await repo.write(guide, await repo.read(readme));
  await repo.remove(readme);
  await repo.commit(moved);
  await expect
    .poll(async () => (await server.commits()).commits[0]?.subject)
    .toBe(moved);

  await workspace
    .getByRole('button', { name: 'Side panel', exact: true })
    .click();
  await workspace.getByRole('tab', { name: 'Files', exact: true }).click();
  await workspace.getByRole('treeitem', { name: guide, exact: true }).click();
  await workspace
    .getByRole('button', { name: 'Timeline', exact: true })
    .click();
  const timeline = workspace.getByRole('list', {
    name: `Timeline of ${guide}`,
    exact: true,
  });
  await expect
    .element(timeline.getByText(`Renamed from ${readme}`, { exact: true }))
    .toBeVisible();
  await expect
    .element(timeline.getByText(`Modified as ${readme}`, { exact: true }))
    .toBeVisible();
  await expect
    .element(timeline.getByText(`Added as ${readme}`, { exact: true }))
    .toBeVisible();
  await expect
    .element(
      timeline.getByText('Start of this file’s history.', { exact: true }),
    )
    .toBeVisible();

  await timeline
    .getByRole('button', { name: new RegExp(`^${explained}`) })
    .click();
  const commit = workspace.getByRole('tabpanel');
  await expect
    .element(commit.getByRole('heading', { name: explained, exact: true }))
    .toBeVisible();
  await expect
    .element(commit.getByText('A change to review.', { exact: true }))
    .toBeVisible();
});
