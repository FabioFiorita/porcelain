import { userEvent } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';

const binary = 'binary\u0000content\n';
const picture =
  '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="teal"/></svg>\n';

test.for([
  { path: 'data.bin', tracked: true, text: binary },
  { path: 'logo.svg', tracked: true, text: picture },
  { path: 'new.bin', tracked: false, text: binary },
  {
    path: 'a-very-long-binary-document-name-for-file-actions.bin',
    tracked: true,
    text: binary,
  },
])(
  'non-text $path keeps working file actions in its pane',
  async ({ path, tracked, text }, { render, repo, server }) => {
    if (tracked) {
      await repo.write('.gitattributes', '*.svg binary\n');
      await repo.write(path, text);
      await repo.commit('Add non-text file');
    }
    await repo.write(path, `${text}\n`);
    const app = await render.route('/');
    await expect
      .element(app.page.getByRole('tab', { name: 'Walkthrough', exact: true }))
      .toBeVisible();
    await app.navigate(`${app.location().split('?')[0]}?entry=all-changes`);
    if (path === 'data.bin') {
      const content = app.page.getByRole('listitem', {
        name: 'data.bin: Binary change',
        exact: true,
      });
      await expect.element(content).toBeVisible();
      await app.page
        .getByRole('region', { name: '1 uncommitted change', exact: true })
        .getByRole('button', { name: 'data.bin', exact: true })
        .click();
      await expect.element(content).toHaveFocus();
      await expect
        .element(
          content.getByRole('button', {
            name: 'Comment on data.bin',
            exact: true,
          }),
        )
        .not.toBeInTheDocument();
    }
    await app.navigate(`${app.location().split('?')[0]}?entry=change:${path}`);
    const controls = app.page.getByRole('toolbar', {
      name: 'Document controls',
      exact: true,
    });
    const reviewed = controls.getByRole('button', {
      name: 'Reviewed',
      exact: true,
    });
    await expect.element(reviewed).toBeEnabled();
    await expect
      .element(controls.getByRole('button', { name: 'Comment', exact: true }))
      .not.toBeInTheDocument();
    await expect
      .element(controls.getByRole('button', { name: 'Timeline', exact: true }))
      .toBeVisible();
    await reviewed.click();
    await expect
      .poll(async () =>
        (await server.reviewedFiles()).marks.map((mark) => mark.path),
      )
      .toContain(path);
    await expect.element(reviewed).toHaveAttribute('aria-pressed', 'true');
    await userEvent.keyboard('r');
    await expect
      .poll(async () =>
        (await server.reviewedFiles()).marks.map((mark) => mark.path),
      )
      .not.toContain(path);
    await userEvent.keyboard('c');
    await expect
      .element(app.page.getByRole('textbox', { name: 'Comment', exact: true }))
      .not.toBeInTheDocument();
    await app.page
      .getByRole('button', { name: 'Open file', exact: true })
      .click();
    await expect
      .element(app.page.getByRole('tab', { name: path, exact: true }))
      .toHaveAttribute('data-entry', `file:${path}`);
    await app.navigate(`${app.location().split('?')[0]}?entry=change:${path}`);
    await app.page
      .getByRole('button', {
        name: `Discard changes to ${path.split('/').at(-1)}`,
        exact: true,
      })
      .click();
    const dialog = app.page.getByRole('alertdialog', {
      name: `Discard ${path.split('/').at(-1)}?`,
      exact: true,
    });
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect.poll(() => repo.read(path)).toBe(`${text}\n`);
    await app.page
      .getByRole('button', {
        name: `Discard changes to ${path.split('/').at(-1)}`,
        exact: true,
      })
      .click();
    await dialog.getByRole('button', { name: 'Discard', exact: true }).click();
    await expect
      .element(
        app.page.getByText('This change is no longer present.', {
          exact: true,
        }),
      )
      .toBeVisible();
    await app.page
      .getByRole('button', { name: 'Restore', exact: true })
      .click();
    await expect
      .element(
        app.page.getByText(`Restored ${path.split('/').at(-1)}`, {
          exact: true,
        }),
      )
      .toBeVisible();
    await expect.poll(() => repo.read(path)).toBe(`${text}\n`);
  },
);
