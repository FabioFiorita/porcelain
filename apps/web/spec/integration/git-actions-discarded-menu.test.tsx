import { userEvent } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';

test('a discarded rename is listed in the Git menu and restoring it brings the renamed file back', async ({
  render,
  repo,
}) => {
  const original = 'original-document.md';
  const renamed = 'renamed-document.md';
  await repo.write(original, 'A document to rename\n');
  await repo.commit('Add document');
  await repo.rename(original, renamed);
  const app = await render.route('/');
  await expect
    .element(app.page.getByRole('tab', { name: 'Walkthrough', exact: true }))
    .toBeVisible();
  await app.navigate(`${app.location().split('?')[0]}?entry=change:${renamed}`);
  await app.page
    .getByRole('button', { name: `Discard changes to ${renamed}`, exact: true })
    .click();
  await app.page
    .getByRole('alertdialog', { name: `Discard ${renamed}?`, exact: true })
    .getByRole('button', { name: 'Discard', exact: true })
    .click();
  await expect.poll(() => repo.read(original)).toBe('A document to rename\n');
  await app.page
    .getByRole('button', { name: 'Git actions', exact: true })
    .click();
  await app.page
    .getByRole('menu')
    .getByRole('menuitem', {
      name: `Restore discarded rename of ${renamed}`,
      exact: true,
    })
    .click();
  await expect.poll(() => repo.read(renamed)).toBe('A document to rename\n');
});

test('one Escape closes the Git menu while the chosen action shows its explanation', async ({
  render,
  reviewLayout,
}) => {
  const app = await render.workspace();
  const trigger = app.getByRole('button', { name: 'Git actions', exact: true });
  await expect.element(trigger).toBeEnabled();
  reviewLayout.focus(trigger);
  await userEvent.keyboard('{Enter}');
  await expect
    .element(
      app.getByRole('tooltip', { name: 'Commit selected files', exact: true }),
    )
    .toBeVisible();
  await userEvent.keyboard('{Escape}');
  await expect.element(app.getByRole('menu')).not.toBeInTheDocument();
  await expect.element(trigger).toHaveFocus();
});
