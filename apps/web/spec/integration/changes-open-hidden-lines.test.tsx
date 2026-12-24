import { page as browserPage, userEvent } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';

const path = 'long.txt';
const source = Array.from({ length: 60 }, (_, index) => `line ${index + 1}`);
const written = (changes: Record<number, string>) =>
  `${source.map((line, index) => changes[index + 1] ?? line).join('\n')}\n`;

test('hidden lines open in a diff, stay open through a save, and a comment and a discard land on the right lines', async ({
  repo,
  render,
  server,
}) => {
  await browserPage.viewport(1280, 896);
  await repo.write(path, written({}));
  await repo.commit('Add a long file');
  await repo.write(path, written({ 20: 'twenty', 40: 'forty' }));
  const app = await render.route('/');
  await expect
    .element(app.page.getByRole('tab', { name: 'Walkthrough', exact: true }))
    .toBeVisible();
  await app.navigate(`${app.location().split('?')[0]}?entry=change:${path}`);
  const code = app.page.getByRole('region', {
    name: 'Code content',
    exact: true,
  });
  const text = (line: string) => code.getByText(line, { exact: true }).last();
  await expect.element(text('twenty')).toBeVisible();
  await expect.element(text('line 30')).not.toBeInTheDocument();

  await code.getByText('13 unmodified lines', { exact: true }).first().click();
  await expect.element(text('line 30')).toBeVisible();

  await repo.write(
    path,
    written({ 20: 'twenty', 25: 'twenty-five', 40: 'forty' }),
  );
  await expect.element(text('twenty-five')).toBeVisible();
  await expect.element(text('line 30')).toBeVisible();

  await text('30').click();
  await userEvent.keyboard('c');
  await code
    .getByRole('textbox', { name: 'New comment', exact: true })
    .fill('Why is this line here?');
  await code.getByRole('button', { name: 'Comment', exact: true }).click();
  await app.page
    .getByRole('button', { name: 'Comments (1)', exact: true })
    .first()
    .click();
  const comment = app.page
    .getByRole('dialog')
    .getByRole('article', { name: /long\.txt.*30/u });
  await expect
    .element(comment.getByText('Why is this line here?', { exact: true }))
    .toBeVisible();
  await expect.element(comment.getByText(/Outdated/u)).not.toBeInTheDocument();
  await userEvent.keyboard('{Escape}');

  await text('40').click();
  await app.page
    .getByRole('button', { name: `Discard line 40 of ${path}`, exact: true })
    .click();
  await app.page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Discard', exact: true })
    .click();
  await expect
    .poll(async () => (await server.text(path)).text)
    .toBe(written({ 20: 'twenty', 25: 'twenty-five' }));
});

test('a file that changed since its diff was read never opens with the newer lines', async ({
  repo,
  render,
  fetchGate,
  failures,
}) => {
  failures.console(/changed/i);
  await repo.write(path, written({}));
  await repo.commit('Add a long file');
  await repo.write(path, written({ 20: 'twenty' }));
  const gate = fetchGate.holdNextPost('/changes/diffs');
  const app = await render.route('/');
  await expect
    .element(app.page.getByRole('tab', { name: 'Walkthrough', exact: true }))
    .toBeVisible();
  await app.navigate(`${app.location().split('?')[0]}?entry=change:${path}`);
  const code = app.page.getByRole('region', {
    name: 'Code content',
    exact: true,
  });
  await expect.element(code.getByText('twenty', { exact: true })).toBeVisible();
  gate.arm();
  await repo.write(path, `a new first line\n${written({ 20: 'twenty' })}`);
  await gate.requested;
  await code.getByText('16 unmodified lines', { exact: true }).first().click();
  await expect
    .element(
      app.page.getByText('This file has changed since this diff was read.', {
        exact: true,
      }),
    )
    .toBeVisible();
  await expect
    .element(code.getByText('line 5', { exact: true }))
    .not.toBeInTheDocument();
  gate.release();
  await expect
    .element(code.getByText('a new first line', { exact: true }))
    .toBeVisible();
});
