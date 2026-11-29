import { userEvent } from 'vite-plus/test/browser';
import {
  expect,
  test,
  profileMarkdownAutosave,
  replaceEditorContent,
  type Render,
} from './fixtures.tsx';

async function openFile(
  workspace: Awaited<ReturnType<Render['workspace']>>,
  path: string,
) {
  await workspace
    .getByRole('button', { name: 'Side panel', exact: true })
    .click();
  await workspace.getByRole('tab', { name: 'Files', exact: true }).click();
  const file = workspace.getByRole('treeitem', { name: path, exact: true });
  await expect.element(file).toBeVisible();
  await file.click({ button: 'right' });
  await workspace
    .getByRole('menuitem', { name: 'Open file', exact: true })
    .click();
}

test.for(['pause', 'shortcut', 'Done', 'tab close'] as const)(
  'an edited file saves with %s',
  async (method, { workspace, repo, server }) => {
    const readme = repo.readme.path;
    const marker = `Browser ${method} marker`;
    await openFile(workspace, readme);
    await workspace.getByRole('button', { name: 'Edit', exact: true }).click();
    const editor = workspace.getByRole('textbox', {
      name: readme,
      exact: true,
    });
    await expect.element(editor).toBeVisible();
    await replaceEditorContent(editor, marker);
    if (method === 'pause')
      await expect
        .element(workspace.getByText('Saved', { exact: true }))
        .toBeVisible();
    if (method === 'shortcut')
      await userEvent.keyboard('{ControlOrMeta>}s{/ControlOrMeta}');
    if (method === 'Done') {
      await workspace
        .getByRole('button', { name: 'Done', exact: true })
        .click();
      await expect
        .element(workspace.getByRole('button', { name: 'Edit', exact: true }))
        .toBeVisible();
    }
    if (method === 'tab close')
      await workspace
        .getByRole('button', { name: `Close ${readme}`, exact: true })
        .last()
        .click();
    await expect
      .poll(async () => (await server.text(readme)).text)
      .toBe(marker);
    await expect.poll(() => server.fileWriteCount()).toBe(1);
    if (method !== 'shortcut') return;
    await replaceEditorContent(editor, 'Browser second shortcut marker');
    await userEvent.keyboard('{ControlOrMeta>}s{/ControlOrMeta}');
    await expect
      .poll(async () => (await server.text(readme)).text)
      .toBe('Browser second shortcut marker');
    await expect.poll(() => server.fileWriteCount()).toBe(2);
  },
);

test('editing from Markdown Reader pauses parsing through autosave', async ({
  workspace,
  repo,
  server,
}) => {
  const path = repo.readme.path;
  await openFile(workspace, path);
  await expect
    .element(
      workspace.getByRole('heading', {
        name: 'Sample repository',
        exact: true,
      }),
    )
    .toBeVisible();

  const profile = profileMarkdownAutosave(
    path,
    '# Edited heading',
    'Edited heading',
  );
  await expect(profile.then(({ reading }) => reading)).resolves.toBeGreaterThan(
    0,
  );
  await expect(profile).resolves.toMatchObject({ editing: 0 });
  await expect
    .poll(async () => (await server.text(path)).text)
    .toBe('# Edited heading');
});

test('Escape moves focus from the editor to Done without editing', async ({
  workspace,
  repo,
  server,
}) => {
  const path = repo.readme.path;
  const original = (await server.text(path)).text;
  await openFile(workspace, path);
  await workspace.getByRole('button', { name: 'Edit', exact: true }).click();
  const editor = workspace.getByRole('textbox', { name: path, exact: true });
  await editor.click();

  await userEvent.keyboard('{Escape}');
  await expect
    .element(workspace.getByRole('button', { name: 'Done', exact: true }))
    .toHaveFocus();
  await userEvent.keyboard('{Enter}');
  await expect.element(editor).not.toBeInTheDocument();
  await expect.poll(async () => (await server.text(path)).text).toBe(original);
});

test.for(['a selection', 'search'] as const)(
  'Escape dismisses %s and keeps typing in the editor',
  async (dismiss, { workspace, repo, server }) => {
    const path = repo.readme.path;
    const original = (await server.text(path)).text;
    await openFile(workspace, path);
    await workspace.getByRole('button', { name: 'Edit', exact: true }).click();
    await workspace.getByRole('textbox', { name: path, exact: true }).click();
    await userEvent.keyboard('{ControlOrMeta>}{End}{/ControlOrMeta}');
    const search = workspace.getByRole('textbox', {
      name: 'Search',
      exact: true,
    });
    if (dismiss === 'a selection')
      await userEvent.keyboard('{ControlOrMeta>}a{/ControlOrMeta}');
    else {
      await userEvent.keyboard('{ControlOrMeta>}f{/ControlOrMeta}');
      await expect.element(search).toBeVisible();
    }

    await userEvent.keyboard('{Escape}');
    await expect.element(search).not.toBeInTheDocument();
    await userEvent.keyboard('Still typing');
    await userEvent.keyboard('{ControlOrMeta>}s{/ControlOrMeta}');
    await expect
      .poll(async () => (await server.text(path)).text)
      .toBe(`${original}Still typing`);
  },
);
