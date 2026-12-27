import { page as browserPage, userEvent } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';

test('a comment is written on a chosen line without the mouse, and focus returns to its file', async ({
  repo,
  render,
}) => {
  await browserPage.viewport(1280, 896);
  await repo.write('first.txt', 'one\ntwo\n');
  await repo.write('second.txt', 'red\nblue\n');
  await repo.commit('Add two files');
  await repo.write('first.txt', 'one\ntwo\nthree\n');
  await repo.write('second.txt', 'red\nblue\ngreen\nyellow\n');
  const app = await render.route('/');
  await expect
    .element(app.page.getByRole('tab', { name: 'Walkthrough', exact: true }))
    .toBeVisible();
  await app.navigate(`${app.location().split('?')[0]}?entry=all-changes`);
  const header = (name: string) =>
    app.page.getByRole('group', { name, exact: true });
  await expect.element(header('second.txt, file 2 of 2')).toBeVisible();

  await userEvent.keyboard('c');
  await expect
    .element(
      app.page.getByText('Select a line first with N or P.', { exact: true }),
    )
    .toBeInTheDocument();
  await userEvent.keyboard('jk');
  await expect.element(header('first.txt, file 1 of 2')).toHaveFocus();
  await userEvent.keyboard('j');
  await expect.element(header('second.txt, file 2 of 2')).toHaveFocus();

  await userEvent.keyboard('n');
  await expect
    .element(app.page.getByText('Added line 3: green', { exact: true }))
    .toBeInTheDocument();
  await userEvent.keyboard('{Shift>}n{/Shift}');
  await expect
    .element(app.page.getByText('Lines 3 to 4 selected', { exact: true }))
    .toBeInTheDocument();

  await userEvent.keyboard('c');
  await expect
    .element(
      app.page.getByRole('textbox', { name: 'New comment', exact: true }),
    )
    .toHaveFocus();
  await userEvent.keyboard('Why these two?{Control>}{Enter}{/Control}');
  await expect
    .element(
      app.page
        .getByRole('region', { name: 'Code content', exact: true })
        .getByText('Why these two?', { exact: true }),
    )
    .toBeVisible();
  await expect.element(header('second.txt, file 2 of 2')).toHaveFocus();

  await userEvent.keyboard('n');
  await expect
    .element(app.page.getByText('Added line 4: yellow', { exact: true }))
    .toBeInTheDocument();
});
