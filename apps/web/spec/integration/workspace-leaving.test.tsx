import { page as browserPage, userEvent } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';

const LETTERS = Array.from('abcdefghijklmnopqrstuvwxyz/\\?.,[]0456789');
const EVERY_SHORTCUT = [
  ...LETTERS,
  ...LETTERS.map((key) => `Shift+${key.toUpperCase()}`),
  ...LETTERS.filter((key) => key !== 'b' && key !== 'p' && key !== '/').map(
    (key) => `Control+${key}`,
  ),
  ...LETTERS.map((key) => `Alt+${key}`),
  'Control+Enter',
  'Control+Shift+K',
  'Delete',
  'Backspace',
];

test('no shortcut and no click reaches the worktree being left while the next one is read', async ({
  repo,
  render,
  server,
  fetchGate,
  reviewLayout,
}) => {
  await browserPage.viewport(1280, 896);
  await repo.worktree('elsewhere');
  await repo.write('notes.txt', 'Changed notes\n');
  const project = await server.project();
  const left = project.worktrees.find((entry) => entry.main);
  if (!left) throw new Error('The fixture has no main worktree');
  const next = fetchGate.holdNextReviewedRead();
  const route = await render.route(
    `/${project.id}/${left.id}?entry=change:notes.txt`,
  );
  const { page } = route;
  const reviewed = page.getByRole('button', { name: 'Reviewed', exact: true });
  await expect.element(reviewed).toHaveAttribute('aria-pressed', 'false');
  next.arm();
  const tried = reviewLayout.whileLeaving({
    press: EVERY_SHORTCUT,
    click: reviewed,
  });
  const sidebar = page.getByRole('navigation', {
    name: 'Projects and worktrees',
    exact: true,
  });
  await sidebar.getByRole('button', { name: /^elsewhere,/ }).click();
  await expect(tried).resolves.toEqual([]);
  next.release();
  await expect.element(reviewed).not.toBeInTheDocument();
  await route.navigate(`/${project.id}/${left.id}?entry=change:notes.txt`);
  await expect.element(reviewed).toHaveAttribute('aria-pressed', 'false');
  await expect
    .poll(async () => (await server.reviewedFiles()).marks)
    .toEqual([]);
});

test('a mark still being saved when the worktree changes is saved, and only in the worktree it was made in', async ({
  repo,
  render,
  server,
  fetchGate,
}) => {
  await browserPage.viewport(1280, 896);
  await repo.worktree('elsewhere');
  await repo.write('notes.txt', 'Changed notes\n');
  await expect
    .poll(async () => (await server.project()).worktrees.length)
    .toBe(2);
  const project = await server.project();
  const left = project.worktrees.find((entry) => entry.main);
  const other = project.worktrees.find((entry) => !entry.main);
  if (!left || !other) throw new Error('The fixture lacks a worktree');
  const marked = `/${project.id}/${left.id}?entry=change:notes.txt`;
  const saving = fetchGate.holdNextMark();
  const route = await render.route(marked);
  const reviewed = route.page.getByRole('button', {
    name: 'Reviewed',
    exact: true,
  });
  await expect.element(reviewed).toHaveAttribute('aria-pressed', 'false');
  saving.arm();
  await userEvent.keyboard('r');
  await saving.requested;
  await expect.element(reviewed).toHaveAttribute('aria-pressed', 'true');
  await route.navigate(`/${project.id}/${other.id}`);
  await expect.element(reviewed).not.toBeInTheDocument();
  await userEvent.keyboard('r');
  saving.release();
  await expect
    .poll(async () =>
      (await server.reviewedFiles()).marks.map((mark) => mark.path),
    )
    .toEqual(['notes.txt']);
  await expect
    .poll(async () => (await server.reviewedFilesIn(other.id)).marks)
    .toEqual([]);
  await route.navigate(marked);
  await expect.element(reviewed).toHaveAttribute('aria-pressed', 'true');
});

test('a commit dialog left open cannot commit once another worktree was chosen', async ({
  repo,
  render,
  server,
  fetchGate,
  reviewLayout,
}) => {
  await browserPage.viewport(1280, 896);
  await repo.worktree('elsewhere');
  await repo.write('notes.txt', 'Changed notes\n');
  await expect
    .poll(async () => (await server.project()).worktrees.length)
    .toBe(2);
  const project = await server.project();
  const left = project.worktrees.find((entry) => entry.main);
  const other = project.worktrees.find((entry) => !entry.main);
  if (!left || !other) throw new Error('The fixture lacks a worktree');
  const next = fetchGate.holdNextReviewedRead();
  const commit = fetchGate.holdNextPost('/git/actions');
  const route = await render.route(`/${project.id}/${left.id}`);
  await route.page.getByRole('button', { name: 'Commit', exact: true }).click();
  const dialog = route.page.getByRole('dialog', {
    name: 'Commit changes',
    exact: true,
  });
  await dialog
    .getByRole('textbox', { name: 'Message', exact: true })
    .fill('Commit in the wrong place');
  const submit = dialog.getByRole('button', {
    name: 'Commit selected files',
    exact: true,
  });
  await expect.element(submit).toBeEnabled();
  next.arm();
  commit.arm();
  const tried = reviewLayout.whileLeaving({ click: submit });
  await route.navigate(`/${project.id}/${other.id}`);
  await tried;
  next.release();
  await expect.element(dialog).not.toBeInTheDocument();
  await expect
    .element(route.page.getByRole('button', { name: 'Commit', exact: true }))
    .toBeVisible();
  await expect.poll(() => commit.held()).toBe(false);
});

test('a file search opened just before the worktree changes stays open for the next one', async ({
  repo,
  render,
  server,
}) => {
  await browserPage.viewport(1280, 896);
  await repo.worktree('elsewhere');
  await expect
    .poll(async () => (await server.project()).worktrees.length)
    .toBe(2);
  const project = await server.project();
  const left = project.worktrees.find((entry) => entry.main);
  const other = project.worktrees.find((entry) => !entry.main);
  if (!left || !other) throw new Error('The fixture lacks a worktree');
  const route = await render.route(`/${project.id}/${left.id}`);
  const search = route.page.getByRole('combobox', {
    name: 'Find a file by name',
    exact: true,
  });
  await userEvent.keyboard('{Control>}p{/Control}');
  await expect.element(search).toHaveFocus();
  await route.navigate(`/${project.id}/${other.id}`);
  await expect
    .element(route.page.getByRole('option', { name: /^Worktree main, / }))
    .toBeVisible();
  await expect.element(search).toHaveFocus();
  await userEvent.keyboard('{Escape}');
  await expect.element(search).not.toBeInTheDocument();
});

test('letters typed on after leaving a text box are not shortcuts, and are again after a pause', async ({
  repo,
  render,
  reviewLayout,
}) => {
  await browserPage.viewport(1280, 896);
  await repo.write('notes.txt', 'Changed notes\n');
  const { page } = await render.route('/');
  await page
    .getByRole('searchbox', { name: 'Search worktrees', exact: true })
    .click();
  await userEvent.keyboard('mai');
  await page.getByRole('tab', { name: 'Walkthrough', exact: true }).click();
  const shortcuts = reviewLayout.shortcutKeys();
  try {
    await userEvent.keyboard('n');
    await expect.poll(() => shortcuts.read()).toEqual([]);
    await expect
      .poll(
        async () => {
          await userEvent.keyboard('n');
          return shortcuts.read();
        },
        { interval: 1_100 },
      )
      .toContain('n');
  } finally {
    shortcuts.stop();
  }
});
