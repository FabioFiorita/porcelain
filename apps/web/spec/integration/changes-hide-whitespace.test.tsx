import { expect, test } from './fixtures.tsx';

test('hiding whitespace leaves the real change, names files with nothing else, and turns partial discard off', async ({
  repo,
  render,
}) => {
  await repo.write('indent.txt', 'first\nsecond\nthird\n');
  await repo.write('spaces.txt', 'only spaces\n');
  await repo.commit('Add two files');
  await repo.write('indent.txt', '  first\n  changed\n  third\n');
  await repo.write('spaces.txt', 'only  spaces\n');
  const app = await render.route('/');
  await expect
    .element(app.page.getByRole('tab', { name: 'Walkthrough', exact: true }))
    .toBeVisible();
  await app.navigate(`${app.location().split('?')[0]}?entry=all-changes`);
  const code = app.page.getByRole('region', {
    name: 'Code content',
    exact: true,
  });
  const row = (name: string) =>
    code.getByRole('button', { name, exact: true }).first();
  const discard = app.page.getByRole('button', {
    name: 'Discard line 2 of indent.txt',
    exact: true,
  });
  const line = code.getByText('2', { exact: true }).last();
  await expect.element(row('indent.txt +3 −3')).toBeVisible();

  await code
    .getByRole('button', { name: 'Hide whitespace', exact: true })
    .click();
  await expect.element(row('indent.txt +1 −1')).toBeVisible();
  await expect
    .element(
      code.getByRole('listitem', {
        name: 'spaces.txt: Only whitespace changed',
        exact: true,
      }),
    )
    .toBeVisible();
  await line.click();
  await expect.element(discard).not.toBeInTheDocument();

  await code
    .getByRole('button', { name: 'Show whitespace', exact: true })
    .click();
  await expect.element(row('indent.txt +3 −3')).toBeVisible();
  await line.click();
  await expect.element(discard).toBeVisible();
});
