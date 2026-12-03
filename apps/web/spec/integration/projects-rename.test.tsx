import { userEvent } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';

test('renaming a project in the navigator shows the new name and the server keeps it', async ({
  navigator,
  server,
}) => {
  const project = await server.project();
  const computer = (await server.inventory()).environment.name;
  const name = 'Browser renamed project';
  const projectButton = navigator.getByRole('button', {
    name: `Project actions: ${project.name} · ${computer}`,
    exact: true,
  });
  await expect.element(projectButton).toBeVisible();
  await projectButton.click();
  await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
  await expect
    .element(
      navigator.getByRole('menuitem', { name: 'Rename project', exact: true }),
    )
    .toHaveFocus();
  await userEvent.keyboard('{Enter}');
  await navigator.getByRole('textbox', { name: 'Name', exact: true }).fill(' ');
  await expect
    .element(navigator.getByRole('button', { name: 'Rename', exact: true }))
    .toBeDisabled();
  await expect
    .element(navigator.getByRole('alert'))
    .toMatchTextContent(/^Enter a project name\.$/);
  await navigator
    .getByRole('textbox', { name: 'Name', exact: true })
    .fill(name);
  await navigator.getByRole('button', { name: 'Rename', exact: true }).click();
  await expect
    .element(
      navigator.getByRole('button', {
        name: `Project actions: ${name} · ${computer}`,
        exact: true,
      }),
    )
    .toBeVisible();
  await expect
    .element(navigator.getByText(name, { exact: true }))
    .toBeVisible();
  await expect.poll(async () => (await server.project()).name).toBe(name);
});
