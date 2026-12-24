import { expect, test } from './fixtures.tsx';

test('marking and unmarking a changed file as reviewed updates its control and the server', async ({
  workspace,
  repo,
  server,
}) => {
  const readme = repo.readme.path;
  const marked = async () =>
    (await server.reviewedFiles()).marks.map((mark) => mark.path);
  const mark = workspace.getByRole('button', {
    name: `Mark ${readme} as reviewed`,
    exact: true,
  });
  const unmark = workspace.getByRole('button', {
    name: `Unmark ${readme} as unreviewed`,
    exact: true,
  });
  await expect.element(mark).toBeVisible();
  await mark.click();
  await expect.element(unmark).toBeEnabled();
  await expect.poll(marked).toContain(readme);

  await unmark.click();
  await expect.element(mark).toBeEnabled();
  await expect.poll(marked).not.toContain(readme);
});

test('a mark shows before the server answers, and goes back with the reason beside its file when the file changed meanwhile', async ({
  repo,
  render,
  server,
  fetchGate,
}) => {
  const readme = repo.readme.path;
  const held = fetchGate.holdNextMark();
  const workspace = await render.workspace();
  const button = (name: string) =>
    workspace.getByRole('button', { name, exact: true });
  held.arm();

  await button(`Mark ${readme} as reviewed`).click();
  await held.requested;
  await expect.element(button(`Unmark ${readme} as unreviewed`)).toBeEnabled();

  await repo.write(readme, 'Changed while the mark was on its way\n');
  held.release();
  await expect
    .element(workspace.getByRole('alert'))
    .toHaveTextContent(`${readme} changed since it was shown.`);
  await expect.element(button(`Mark ${readme} as reviewed`)).toBeEnabled();
  await expect
    .poll(async () => (await server.reviewedFiles()).marks)
    .toEqual([]);
});
