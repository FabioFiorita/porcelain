import { page, userEvent } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';

test('without a coding CLI the commit dialog says drafting is unavailable, and a typed message still commits', async ({
  workspace,
  server,
}) => {
  const message = 'Commit written by hand';
  await expect.poll(() => server.commitModels()).toEqual([]);
  await workspace.getByRole('button', { name: 'Commit', exact: true }).click();
  const dialog = workspace.getByRole('dialog', {
    name: 'Commit changes',
    exact: true,
  });
  await expect
    .element(dialog.getByText('No coding CLI available.', { exact: true }))
    .toBeVisible();
  await expect
    .element(
      dialog.getByRole('combobox', { name: 'Commit model', exact: true }),
    )
    .not.toBeInTheDocument();
  await expect
    .element(
      dialog.getByRole('button', { name: 'Generate with AI', exact: true }),
    )
    .toBeDisabled();
  await expect
    .element(dialog.getByRole('tab', { name: 'Use groups', exact: true }))
    .not.toBeInTheDocument();
  await expect
    .element(dialog.getByRole('tab', { name: 'Amend last', exact: true }))
    .toBeVisible();
  await expect
    .element(
      dialog.getByText('Write or generate a message before committing.', {
        exact: true,
      }),
    )
    .not.toBeInTheDocument();
  const commit = dialog.getByRole('button', {
    name: 'Commit selected files',
    exact: true,
  });
  await expect.element(commit).toBeDisabled();

  await dialog
    .getByRole('textbox', { name: 'Message', exact: true })
    .fill(message);
  await expect.element(commit).toBeEnabled();
  await commit.click();
  await expect.element(dialog).not.toBeInTheDocument();
  await expect
    .element(workspace.getByText('Committed', { exact: true }))
    .toBeVisible();
  await expect
    .element(workspace.getByText(message, { exact: true }))
    .toBeVisible();
  await expect
    .poll(async () => (await server.commits()).commits[0]?.subject)
    .toBe(message);
});

test('the commit dialog opens in the message so typing and Mod+Enter commit', async ({
  workspace,
  server,
}) => {
  await page.viewport(1440, 896);
  try {
    const message = 'Commit typed from the keyboard';
    await workspace
      .getByRole('button', { name: 'Commit', exact: true })
      .click();
    const dialog = workspace.getByRole('dialog', {
      name: 'Commit changes',
      exact: true,
    });
    const field = dialog.getByRole('textbox', {
      name: 'Message',
      exact: true,
    });
    await expect.element(field).toHaveFocus();
    await userEvent.keyboard(message);
    await userEvent.keyboard('{ControlOrMeta>}{Enter}{/ControlOrMeta}');
    await expect.element(dialog).not.toBeInTheDocument();
    await expect
      .poll(async () => (await server.commits()).commits[0]?.subject)
      .toBe(message);
  } finally {
    await page.viewport(414, 896);
  }
});

test('a typed commit, amend or stash message waits in its dialog until Git has used it', async ({
  workspace,
  repo,
  server,
}) => {
  const open = async (name: 'Commit' | 'Amend' | 'Stash changes') => {
    await workspace
      .getByRole('button', { name: 'Git actions', exact: true })
      .click();
    await workspace
      .getByRole('menuitem', { name: new RegExp(`^${name}`) })
      .click();
    const dialog = workspace.getByRole('dialog');
    return {
      dialog,
      field: dialog.getByRole('textbox', { name: 'Message', exact: true }),
    };
  };
  const close = async (dialog: ReturnType<typeof workspace.getByRole>) => {
    await userEvent.keyboard('{Escape}');
    await expect.element(dialog).not.toBeInTheDocument();
  };
  const canCommit = workspace.getByRole('button', {
    name: 'Commit',
    exact: true,
    disabled: false,
  });
  const change = async (text: string) => {
    await expect.element(canCommit).not.toBeInTheDocument();
    await repo.write(repo.readme.path, text);
    await expect.element(canCommit).toBeVisible();
  };
  const typed = {
    Commit: 'Half a commit message',
    Amend: 'Half an amended message',
    'Stash changes': 'Half a stash message',
  };
  const names = ['Commit', 'Amend', 'Stash changes'] as const;
  for (const name of names) {
    const { dialog, field } = await open(name);
    await field.fill(typed[name]);
    await close(dialog);
  }
  for (const name of names) {
    const { dialog, field } = await open(name);
    await expect.element(field).toHaveValue(typed[name]);
    await close(dialog);
  }

  const commit = await open('Commit');
  await userEvent.keyboard(', finished');
  await expect.element(commit.field).toHaveValue(`${typed.Commit}, finished`);
  await commit.dialog
    .getByRole('button', { name: 'Commit selected files', exact: true })
    .click();
  await expect.element(commit.dialog).not.toBeInTheDocument();
  await expect
    .poll(async () => (await server.commits()).commits[0]?.subject)
    .toBe(`${typed.Commit}, finished`);

  await change('Changed again\n');
  const stash = await open('Stash changes');
  await stash.dialog
    .getByRole('button', { name: 'Stash changes', exact: true })
    .click();
  await expect.element(stash.dialog).not.toBeInTheDocument();

  await change('Changed once more\n');
  for (const [name, value] of [
    ['Commit', ''],
    ['Amend', `${typed.Commit}, finished`],
    ['Stash changes', 'Porcelain review'],
  ] as const) {
    const { dialog, field } = await open(name);
    await expect.element(field).toHaveValue(value);
    await close(dialog);
  }
});
