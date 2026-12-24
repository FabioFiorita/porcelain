import { expect, test } from './fixtures.ts';

test('open tabs, a pinned tab and a collapsed diff come back after a reload', async ({
  app,
  repo,
}) => {
  const readme = repo.readme.path;
  const notes = 'notes.md';
  await repo.write(notes, '# Notes\n');
  const opened = await app.open(await app.link('this'));
  const openFile = async (path: string) => {
    await opened
      .getByRole('button', { name: 'Side panel', exact: true })
      .click();
    await opened.getByRole('tab', { name: 'Files', exact: true }).click();
    const file = opened.getByRole('treeitem', { name: path, exact: true });
    await expect(file).toBeVisible();
    await file.click({ button: 'right' });
    await opened
      .getByRole('menuitem', { name: 'Open file', exact: true })
      .click();
    await expect(
      opened.getByRole('tab', { name: new RegExp(path) }),
    ).toBeVisible();
  };
  await openFile(readme);
  await openFile(notes);
  await opened
    .getByRole('tab', { name: new RegExp(readme) })
    .click({ button: 'right' });
  await opened.getByRole('menuitem', { name: 'Pin', exact: true }).click();
  await expect(
    opened.getByRole('button', { name: `Unpin ${readme}`, exact: true }),
  ).toBeVisible();
  await opened.getByRole('button', { name: 'Side panel', exact: true }).click();
  await opened
    .getByRole('complementary', { name: 'Review sidebar', exact: true })
    .getByRole('tab', { name: 'Changes', exact: true })
    .click();
  await opened
    .getByRole('button', { name: 'All changes', exact: true })
    .click();
  await opened
    .getByRole('button', { name: `Collapse ${readme}`, exact: true })
    .click();
  await expect(
    opened.getByRole('button', { name: `Expand ${readme}`, exact: true }),
  ).toBeVisible();

  await app.reload();

  await expect(
    opened.getByRole('button', { name: `Expand ${readme}`, exact: true }),
  ).toBeVisible();
  await expect(
    opened.getByRole('button', { name: `Unpin ${readme}`, exact: true }),
  ).toBeVisible();
  await expect(
    opened.getByRole('tab', { name: new RegExp(notes) }),
  ).toBeVisible();
  await opened.getByRole('tab', { name: new RegExp(notes) }).click();
  await expect(
    opened.getByRole('button', { name: `Close ${notes}`, exact: true }),
  ).toBeVisible();
});

test('a reloaded split keeps shortcuts on the saved side pane and closing it preserves Review', async ({
  app,
  repo,
}) => {
  const opened = await app.open(await app.link('this'));
  await opened.getByRole('button', { name: 'Side panel', exact: true }).click();
  await opened.getByRole('tab', { name: 'Files', exact: true }).click();
  await opened
    .getByRole('treeitem', { name: repo.readme.path, exact: true })
    .click({ button: 'right' });
  await opened.getByRole('menuitem', { name: /Open to the side/ }).click();
  const right = opened.getByRole('region', { name: 'Right pane', exact: true });
  await expect(right).toHaveAttribute('data-focused', 'true');
  await app.reload();
  await expect(right).toHaveAttribute('data-focused', 'true');
  await expect(
    right.getByRole('tab', { name: repo.readme.path, exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await opened.keyboard.press('Alt+w');
  await expect(right).not.toBeAttached();
  await expect(
    opened.getByRole('tab', { name: 'Walkthrough', exact: true }),
  ).toBeVisible();
});

test('returning to a worktree restores its selected document and focused pane', async ({
  app,
  page,
  repo,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await repo.write('notes.md', '# Main checkout notes\n');
  await repo.write('other.md', '# Other document\n');
  await repo.worktree('linked');

  const opened = await app.open(await app.link('this'));
  const navigator = opened.getByRole('navigation', {
    name: 'Projects and worktrees',
    exact: true,
  });
  const main = navigator.getByRole('button', { name: /Main worktree/ });
  const linked = navigator.getByRole('button', { name: /^linked,/ });
  await main.click();
  await expect(main).toHaveAttribute('aria-current', 'page');
  const mainPath = app.address().path;
  await opened.keyboard.press('Alt+1');
  const notes = opened.getByRole('tab', { name: 'notes.md', exact: true });
  const review = opened.getByRole('tab', { name: 'Walkthrough', exact: true });
  const file = (name: string) =>
    opened.getByRole('treeitem', { name, exact: true });
  await file('notes.md').click();
  await file('other.md').click({ button: 'right' });
  await opened.getByRole('menuitem', { name: /Open to the side/ }).click();
  await review.click();
  const right = opened.getByRole('region', { name: 'Right pane', exact: true });
  await right.getByRole('tab', { name: 'other.md', exact: true }).click();

  await linked.click();
  await expect(linked).toHaveAttribute('aria-current', 'page');
  await expect(notes).not.toBeAttached();
  await main.click();
  await expect(review).toHaveAttribute('aria-selected', 'true');
  await expect(right).toHaveAttribute('data-focused', 'true');
  await expect(
    right.getByRole('tab', { name: 'other.md', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');

  await app.reload();
  await expect(review).toHaveAttribute('aria-selected', 'true');
  await expect(right).toHaveAttribute('data-focused', 'true');
  await app.follow(mainPath + '?entry=file%3Anotes.md');
  await expect(notes).toHaveAttribute('aria-selected', 'true');
  await expect(
    opened.getByRole('heading', { name: 'Main checkout notes', exact: true }),
  ).toBeVisible();
});
