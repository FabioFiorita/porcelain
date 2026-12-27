import { userEvent } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';

test('pushing to a remote whose address Porcelain cannot use is refused in the Git button box, which keeps the reason until closed, and the branch gains no upstream', async ({
  workspace,
  repo,
  server,
}) => {
  const branch = (await server.gitStatus()).branch?.name;
  await repo.remote('origin', 'git://127.0.0.1:9/remote.git');
  await workspace
    .getByRole('button', { name: 'Git actions', exact: true })
    .click();
  const push = workspace.getByRole('menuitem', { name: /^Push/ });
  await expect.element(push).toBeEnabled();
  await expect
    .element(workspace.getByRole('menuitem', { name: /^Pull/ }))
    .toHaveAttribute('aria-disabled', 'true');
  await push.click();
  const box = workspace.getByRole('dialog', {
    name: 'Push did not run',
    exact: true,
  });
  await expect.element(box).toBeVisible();
  await expect
    .element(
      box.getByText(
        /The remote URL is not one Porcelain can use\. It supports a local path, SSH, and HTTPS/,
      ),
    )
    .toBeVisible();
  await userEvent.keyboard('{Escape}');
  await expect.element(box).not.toBeInTheDocument();
  await expect
    .poll(async () => (await server.gitStatus()).branch)
    .toEqual({
      name: branch,
      ahead: 0,
      behind: 0,
      pushTarget: {
        remoteName: 'origin',
        destinationRef: `refs/heads/${branch}`,
      },
      stashes: [],
      discarded: [],
    });
});

test('a lost Push response offers Check outcome and reads the existing receipt without submitting another Push', async ({
  render,
  repo,
  server,
  fetchGate,
  live,
}) => {
  const traffic = fetchGate.loseNextGitActionResponse();
  const workspace = await render.workspace();
  await repo.remote('origin', 'git://127.0.0.1:9/remote.git');
  await workspace
    .getByRole('button', { name: 'Git actions', exact: true })
    .click();
  await expect
    .element(workspace.getByRole('menuitem', { name: /^Push/ }))
    .toBeEnabled();
  live.drop();
  await expect.poll(() => live.connected()).toBe(false);
  await workspace.getByRole('menuitem', { name: /^Push/ }).click();
  const progress = workspace.getByRole('dialog');
  await expect
    .element(
      progress.getByRole('button', { name: 'Check outcome', exact: true }),
    )
    .toBeEnabled();
  await expect
    .element(progress.getByRole('alert'))
    .toMatchTextContent(/could not reach/i);
  await progress
    .getByRole('button', { name: 'Check outcome', exact: true })
    .click();
  await expect
    .element(
      workspace.getByRole('dialog', { name: 'Push did not run', exact: true }),
    )
    .toBeVisible();
  await expect.poll(() => traffic.writes.length).toBe(1);
  await expect.poll(() => traffic.reads.length).toBe(1);
  await expect
    .poll(async () => (await server.gitStatus()).branch?.upstream)
    .toBeUndefined();
  live.restore();
  await userEvent.keyboard('{Escape}');
});

test('a new branch pushes twice and Pull follows it, and a branch made from its remote copy pushes to its own name instead', async ({
  workspace,
  repo,
  projectHome,
  server,
}) => {
  const branch = 'journey-push';
  await repo.commit('Commit the sample change first');
  await repo.branch(branch);
  await repo.switch(branch);
  await repo.remote('origin', await projectHome.repository('journey-remote'));
  await expect
    .poll(async () => (await server.gitStatus()).branch?.name)
    .toBe(branch);
  const menu = workspace.getByRole('button', {
    name: 'Git actions',
    exact: true,
  });
  await menu.click();
  await workspace.getByRole('menuitem', { name: /^Push/ }).click();
  await expect
    .element(workspace.getByText('Pushed', { exact: true }))
    .toBeVisible();
  await menu.click();
  await expect
    .element(workspace.getByRole('menuitem', { name: /^Pull/ }))
    .not.toHaveAttribute('aria-disabled', 'true');
  await userEvent.keyboard('{Escape}');

  await repo.write(repo.readme.path, 'Second push\n');
  await repo.commit('Second');
  await workspace.getByRole('button', { name: 'Push', exact: true }).click();
  await expect
    .element(workspace.getByText('Pushed 1 commit', { exact: true }))
    .toBeVisible();
  await expect
    .poll(async () => (await server.gitStatus()).branch)
    .toMatchObject({ upstream: `origin/${branch}`, ahead: 0, behind: 0 });

  const topic = 'journey-topic';
  await repo.branch(topic, `origin/${branch}`);
  await repo.switch(topic);
  await repo.write(repo.readme.path, 'Only on the topic\n');
  await repo.commit('Topic');
  await menu.click();
  await expect
    .element(
      workspace.getByRole('menuitem', {
        name: `Pull from origin/${branch}`,
        exact: true,
      }),
    )
    .toBeVisible();
  await userEvent.keyboard('{Escape}');
  const named = workspace.getByRole('button', {
    name: `Push to origin/${topic}`,
    exact: true,
  });
  await expect.element(named).toHaveTextContent(`Push 1 to origin/${topic}`);
  await named.click();
  await expect
    .poll(async () => (await server.gitStatus()).branch)
    .toMatchObject({ upstream: `origin/${topic}`, ahead: 0 });
});
