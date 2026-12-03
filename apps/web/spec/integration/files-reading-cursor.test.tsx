import { expect, test } from './fixtures.tsx';

test('reading a file shows the text cursor over its code lines', async ({
  repo,
  render,
  reviewLayout,
  server,
}) => {
  await repo.write('cursor.ts', 'export const cursor = "Readable source";\n');
  const project = await server.project();
  const worktree = project.worktrees.find((worktree) => worktree.main);
  if (!worktree) throw new Error('The fixture has no main worktree.');
  const app = await render.route(
    `/${project.id}/${worktree.id}?entry=file:cursor.ts`,
  );
  const code = app.page.getByRole('region', {
    name: 'Code content',
    exact: true,
  });
  await expect
    .poll(() => reviewLayout.codeLineCursor(code, 1), { timeout: 5_000 })
    .toBeDefined();
  await expect.poll(() => reviewLayout.codeLineCursor(code, 1)).toBe('text');
});
