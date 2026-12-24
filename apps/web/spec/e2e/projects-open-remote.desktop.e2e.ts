import { keepManualWalkthroughs } from '../kit/open-project.ts';
import { closeSettings } from '../kit/settings.ts';
import { archiveFixture } from '../kit/archive-fixture.ts';
import { expect, test, type Page } from './fixtures.ts';

function mainCheckoutPattern(project: string, computer: string) {
  const name = `, ${project}, ${computer}, Main worktree`;
  return `${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:,|$)`;
}

async function addRemoteComputer(page: Page, link: string, name: string) {
  await page
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await settings
    .getByRole('button', { name: 'Computers', exact: true })
    .click();
  await settings
    .getByRole('textbox', { name: 'Pairing link', exact: true })
    .fill(link);
  await settings.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(
    settings
      .getByRole('list', { name: 'Computers', exact: true })
      .getByRole('listitem', { name, exact: true }),
  ).toBeVisible();
  await closeSettings(settings.page());
  await page
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name, exact: true }),
  ).not.toBeAttached();
}

test('matching Git remotes share one project heading and keep their checkout routes', async ({
  page,
  app,
  repo,
  remote,
  server,
}) => {
  await repo.remote('origin', 'https://git.example.test/acme/widgets.git');
  await remote.repo.remote('origin', 'git@git.example.test:acme/widgets.git');
  await repo.worktree('grouped-topic-old');
  await remote.repo.worktree('grouped-topic-recent');
  await remote.repo.commitAfterMain('grouped-topic-recent', 'A later commit');
  const [local, other] = await Promise.all([
    server.inventory(),
    remote.server.inventory(),
  ]);
  const localProject = local.projects[0];
  const remoteProject = other.projects[0];
  const localCheckout = localProject?.worktrees.find((item) => item.main);
  const remoteCheckout = remoteProject?.worktrees.find((item) => item.main);
  if (!localProject || !remoteProject || !localCheckout || !remoteCheckout)
    throw new Error('Missing fixture checkouts');
  await expect
    .poll(async () => (await server.inventory()).projects[0]?.repositoryKey)
    .toBe('git.example.test/acme/widgets');
  await expect
    .poll(
      async () => (await remote.server.inventory()).projects[0]?.repositoryKey,
    )
    .toBe('git.example.test/acme/widgets');
  const name = [localProject.name, remoteProject.name].sort((a, b) =>
    a.localeCompare(b),
  )[0];
  const link = await app.remoteLink();
  await app.open(await app.link('this'));
  await addRemoteComputer(page, link, other.environment.name);
  await page.setViewportSize({ width: 1440, height: 900 });
  const sidebar = page.getByRole('navigation', {
    name: 'Projects and worktrees',
    exact: true,
  });
  const computers = [
    [localProject.name, local.environment.name],
    [remoteProject.name, other.environment.name],
  ]
    .sort(
      ([aProject = '', aComputer = ''], [bProject = '', bComputer = '']) =>
        aProject.localeCompare(bProject) || aComputer.localeCompare(bComputer),
    )
    .map(([, computer]) => computer)
    .join(', ');
  const collapse = sidebar.getByRole('button', {
    name: `Collapse ${name} · ${computers}`,
    exact: true,
  });
  const expand = sidebar.getByRole('button', {
    name: `Expand ${name} · ${computers}`,
    exact: true,
  });
  await expect(collapse).toHaveCount(1);
  const actions = sidebar.getByRole('button', {
    name: `Project actions: ${name}`,
    exact: true,
  });
  await expect(actions).toHaveCount(1);
  await actions.click();
  for (const computer of [local.environment.name, other.environment.name])
    await expect(
      page.getByRole('menuitem', { name: computer, exact: true }),
    ).toBeVisible();
  await page
    .getByRole('menuitem', { name: other.environment.name, exact: true })
    .hover();
  await expect(
    page.getByRole('menuitem', { name: 'Rename project', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const localRow = sidebar.getByRole('button', {
    name: new RegExp(
      mainCheckoutPattern(localProject.name, local.environment.name),
    ),
  });
  const remoteRow = sidebar.getByRole('button', {
    name: new RegExp(
      mainCheckoutPattern(remoteProject.name, other.environment.name),
    ),
  });
  await expect(
    sidebar.getByRole('img', { name: /^Computer: / }),
  ).not.toBeAttached();
  for (const [computer, project, row] of [
    [local.environment.name, localProject.name, localRow],
    [other.environment.name, remoteProject.name, remoteRow],
  ] as const) {
    const section = sidebar.getByRole('list', { name: computer, exact: true });
    await expect(section.getByText(computer, { exact: true })).toBeVisible();
    await expect(
      section.getByRole('button', {
        name: new RegExp(mainCheckoutPattern(project, computer)),
      }),
    ).toBeVisible();
    await expect(row.getByText(computer, { exact: true })).not.toBeAttached();
  }
  const checkouts = sidebar.getByRole('button', {
    name: /, Main worktree(?:,|$)|^grouped-topic-/,
  });
  await expect(checkouts).toHaveCount(4);
  for (const [index, name] of [
    new RegExp(`, ${local.environment.name}, Main worktree(?:,|$)`),
    new RegExp(`^grouped-topic-old, .*, ${local.environment.name}(?:,|$)`),
    new RegExp(`, ${other.environment.name}, Main worktree(?:,|$)`),
    new RegExp(`^grouped-topic-recent, .*, ${other.environment.name}(?:,|$)`),
  ].entries())
    await expect(checkouts.nth(index)).toHaveAccessibleName(name);
  const search = sidebar.getByRole('searchbox', {
    name: 'Search worktrees',
    exact: true,
  });
  await search.press('ArrowUp');
  await expect(checkouts.nth(3)).toBeFocused();
  await collapse.click();
  await expect(localRow).not.toBeAttached();
  await expect(remoteRow).not.toBeAttached();
  await expect(
    sidebar.getByText(other.environment.name, { exact: true }),
  ).not.toBeAttached();
  await actions.click();
  await expect(
    page.getByRole('menuitem', { name: 'Move to top', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expand.click();
  await remoteRow.click();
  await expect
    .poll(() => app.address().path)
    .toBe(
      `/remotes/${other.environmentId}/${remoteProject.id}/${remoteCheckout.id}`,
    );
  await expect(remoteRow).toHaveAttribute('aria-current', 'page');
  await app.open('/');
  await expect
    .poll(() => app.address().path)
    .toBe(
      `/remotes/${other.environmentId}/${remoteProject.id}/${remoteCheckout.id}`,
    );
  await localRow.click();
  await expect
    .poll(() => app.address().path)
    .toBe(`/${localProject.id}/${localCheckout.id}`);
  await expect(localRow).toHaveAttribute('aria-current', 'page');
  const outage = await app.dropRemoteComputer(link);
  try {
    await outage.healthFailure;
    await app.reload();
    await expect(collapse).toHaveCount(1);
    await expect(remoteRow).toBeDisabled();
    await expect(localRow).toBeEnabled();
  } finally {
    await outage.restore();
  }
});

test('the navigator keeps a remote project visible after an offline reload', async ({
  pairedPage: page,
  app,
  remote,
}) => {
  const { environment } = await remote.server.inventory();
  const project = await remote.server.project();
  const link = await app.remoteLink();
  await addRemoteComputer(page, link, environment.name);
  await page.setViewportSize({ width: 1440, height: 900 });

  const navigation = page.getByRole('navigation', {
    name: 'Projects and worktrees',
    exact: true,
  });
  const checkout = navigation.getByRole('button', {
    name: new RegExp(mainCheckoutPattern(project.name, environment.name)),
  });
  await expect(checkout).toBeEnabled();
  const outage = await app.dropRemoteComputer(link);
  try {
    await outage.healthFailure;
    await app.reload();
    await expect(checkout).toBeVisible();
    await expect(checkout).toBeDisabled();
    await expect(
      navigation.getByRole('status').getByRole('button', {
        name: `${environment.name} offline. Manage computers`,
        exact: true,
      }),
    ).toBeVisible();
  } finally {
    await outage.restore();
  }
});

const paths = (inventory: {
  projects: readonly { worktrees: readonly { path: string }[] }[];
}) =>
  inventory.projects.flatMap((project) =>
    project.worktrees.map((worktree) => worktree.path),
  );

test('the desktop app opens a project on another computer from the Open project menu and shows its worktree', async ({
  pairedPage,
  app,
  server,
  remote,
}) => {
  const other = await remote.server.inventory();
  const elsewhere = await remote.projectHome.repository('landing-site');

  await pairedPage
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();
  await pairedPage
    .getByRole('button', { name: 'Settings', exact: true })
    .click();
  const settings = pairedPage.getByRole('dialog', {
    name: 'Settings',
    exact: true,
  });
  await settings
    .getByRole('button', { name: 'Computers', exact: true })
    .click();
  await settings
    .getByRole('textbox', { name: 'Pairing link', exact: true })
    .fill(await app.remoteLink());
  await settings.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(
    settings
      .getByRole('list', { name: 'Computers', exact: true })
      .getByRole('listitem', { name: other.environment.name, exact: true }),
  ).toBeVisible();
  await closeSettings(settings.page());
  await pairedPage
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();
  await expect(
    pairedPage.getByRole('button', {
      name: other.environment.name,
      exact: true,
    }),
  ).not.toBeAttached();

  await pairedPage
    .getByRole('button', { name: 'Open project', exact: true })
    .click();
  const menu = pairedPage.getByRole('menu');
  await expect(
    menu.getByRole('menuitem', { name: 'This computer', exact: true }),
  ).toBeEnabled();
  await menu
    .getByRole('menuitem', { name: other.environment.name, exact: true })
    .click();
  const dialog = pairedPage.getByRole('dialog', {
    name: 'Open project',
    exact: true,
  });
  await expect(
    dialog.getByText(`Browse for a repository on ${other.environment.name}.`, {
      exact: true,
    }),
  ).toBeVisible();
  await dialog
    .getByRole('button', { name: 'landing-site', exact: true })
    .click();
  await dialog
    .getByRole('button', { name: 'Open repository', exact: true })
    .click();
  await expect(dialog).not.toBeAttached();
  await keepManualWalkthroughs(pairedPage, 'landing-site');
  await expect(
    pairedPage.getByRole('dialog', { name: 'Sidebar', exact: true }),
  ).not.toBeAttached();
  await pairedPage
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();

  await expect
    .poll(async () => paths(await remote.server.inventory()))
    .toContain(elsewhere);
  await expect
    .poll(async () => paths(await server.inventory()))
    .not.toContain(elsewhere);
  const project = (await remote.server.inventory()).projects.find((entry) =>
    entry.worktrees.some((worktree) => worktree.path === elsewhere),
  );
  const worktree = project?.worktrees.find((entry) => entry.available);
  await expect
    .poll(() => app.address().path)
    .toBe(
      `/remotes/${other.environmentId}/${project?.id ?? ''}/${worktree?.id ?? ''}`,
    );
  await expect(
    pairedPage.getByRole('button', {
      name: `Project actions: landing-site · ${other.environment.name}`,
      exact: true,
    }),
  ).toBeVisible();
  const navigator = pairedPage.getByRole('navigation', {
    name: 'Projects and worktrees',
    exact: true,
  });
  const checkout = navigator.getByRole('button', {
    name: new RegExp(
      mainCheckoutPattern('landing-site', other.environment.name),
    ),
  });
  await expect(checkout).toBeVisible();
  await expect(checkout).toHaveAttribute('aria-current', 'page');
  await expect(
    checkout.getByText('landing-site', { exact: true }),
  ).not.toHaveAttribute('data-clipped');
  await navigator
    .getByRole('searchbox', {
      name: 'Search worktrees',
      exact: true,
    })
    .fill('landing-site');
  await expect(checkout).toBeVisible();
});

test('This computer in the Open project menu still opens a project on this computer', async ({
  projectHome,
  pairedPage,
  app,
  server,
  remote,
}) => {
  const here = await projectHome.repository('here');
  await addRemoteComputer(
    pairedPage,
    await app.remoteLink(),
    (await remote.server.inventory()).environment.name,
  );
  await pairedPage
    .getByRole('button', { name: 'Open project', exact: true })
    .click();
  await pairedPage
    .getByRole('menu')
    .getByRole('menuitem', { name: 'This computer', exact: true })
    .click();
  const dialog = pairedPage.getByRole('dialog', {
    name: 'Open project',
    exact: true,
  });
  await expect(
    dialog.getByText('Browse for a repository on the Porcelain server.', {
      exact: true,
    }),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'here', exact: true }).click();
  await dialog
    .getByRole('button', { name: 'Open repository', exact: true })
    .click();
  await expect(dialog).not.toBeAttached();
  await keepManualWalkthroughs(pairedPage, 'here');
  await expect(
    pairedPage.getByRole('dialog', { name: 'Sidebar', exact: true }),
  ).not.toBeAttached();
  await pairedPage
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();

  await expect
    .poll(async () => paths(await server.inventory()))
    .toContain(here);
  await expect
    .poll(async () => paths(await remote.server.inventory()))
    .not.toContain(here);
  const project = (await server.inventory()).projects.find((entry) =>
    entry.worktrees.some((worktree) => worktree.path === here),
  );
  const worktree = project?.worktrees.find((entry) => entry.available);
  await expect
    .poll(() => app.address().path)
    .toBe(`/${project?.id ?? ''}/${worktree?.id ?? ''}`);
  await expect(
    pairedPage.getByRole('button', {
      name: `Project actions: here · ${(await server.inventory()).environment.name}`,
      exact: true,
    }),
  ).toBeVisible();
});

test('the desktop sidebar renames and removes a project on another computer, and that computer keeps the change while this computer’s project still renames here', async ({
  pairedPage,
  app,
  server,
  remote,
}) => {
  const local = await server.project();
  const other = await remote.server.inventory();
  const project = await remote.server.project();
  await addRemoteComputer(
    pairedPage,
    await app.remoteLink(),
    other.environment.name,
  );
  const computer = (await server.inventory()).environment.name;
  const remoteActions = (name: string) =>
    pairedPage.getByRole('button', {
      name: `Project actions: ${name} · ${other.environment.name}`,
      exact: true,
    });
  const rename = pairedPage.getByRole('dialog', {
    name: 'Rename project',
    exact: true,
  });
  const renamed = 'Renamed on the other computer';

  await remoteActions(project.name).click();
  await pairedPage
    .getByRole('menuitem', { name: 'Rename project', exact: true })
    .click();
  await rename
    .getByRole('textbox', { name: 'Name', exact: true })
    .fill(renamed);
  await rename.getByRole('button', { name: 'Rename', exact: true }).click();
  await expect(rename).not.toBeAttached();
  await expect(remoteActions(renamed)).toBeVisible();
  await expect(
    pairedPage
      .getByRole('navigation', { name: 'Projects and worktrees', exact: true })
      .getByText(renamed, { exact: true }),
  ).toBeVisible();
  await expect
    .poll(async () => (await remote.server.project()).name)
    .toBe(renamed);
  await expect.poll(async () => (await server.project()).name).toBe(local.name);

  const remove = pairedPage.getByRole('alertdialog', {
    name: `Remove ${renamed} from Porcelain?`,
    exact: true,
  });
  await remoteActions(renamed).click();
  await pairedPage
    .getByRole('menuitem', { name: 'Remove from Porcelain', exact: true })
    .click();
  await remove.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(remove).not.toBeAttached();
  await expect(remoteActions(renamed)).toBeVisible();

  await remoteActions(renamed).click();
  await pairedPage
    .getByRole('menuitem', { name: 'Remove from Porcelain', exact: true })
    .click();
  await remove
    .getByRole('button', { name: 'Remove from Porcelain', exact: true })
    .click();
  await expect(remove).not.toBeAttached();
  await expect(remoteActions(renamed)).not.toBeAttached();
  await expect
    .poll(async () =>
      (await remote.server.inventory()).projects.map((entry) => entry.id),
    )
    .toEqual([]);
  await expect
    .poll(async () =>
      (await server.inventory()).projects.map((entry) => entry.id),
    )
    .toEqual([local.id]);

  const named = 'Renamed on this computer';
  await pairedPage
    .getByRole('button', {
      name: `Project actions: ${local.name} · ${computer}`,
      exact: true,
    })
    .click();
  await pairedPage
    .getByRole('menuitem', { name: 'Rename project', exact: true })
    .click();
  await rename.getByRole('textbox', { name: 'Name', exact: true }).fill(named);
  await rename.getByRole('button', { name: 'Rename', exact: true }).click();
  await expect(rename).not.toBeAttached();
  await expect(
    pairedPage.getByRole('button', {
      name: `Project actions: ${named} · ${computer}`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    pairedPage
      .getByRole('navigation', { name: 'Projects and worktrees', exact: true })
      .getByText(named, { exact: true }),
  ).toBeVisible();
  await expect.poll(async () => (await server.project()).name).toBe(named);
});

test('a rename dialog for another computer’s project is disabled with the reason once that computer stops accepting this app', async ({
  pairedPage,
  app,
  remote,
}) => {
  const other = await remote.server.inventory();
  const project = await remote.server.project();
  await addRemoteComputer(
    pairedPage,
    await app.remoteLink(),
    other.environment.name,
  );
  await pairedPage
    .getByRole('button', {
      name: `Project actions: ${project.name} · ${other.environment.name}`,
      exact: true,
    })
    .click();
  await pairedPage
    .getByRole('menuitem', { name: 'Rename project', exact: true })
    .click();
  const rename = pairedPage.getByRole('dialog', {
    name: 'Rename project',
    exact: true,
  });
  const submit = rename.getByRole('button', { name: 'Rename', exact: true });
  await expect(submit).toBeEnabled();

  const device = (await remote.server.devices()).find(
    (entry) => entry.label === 'Remote computer',
  );
  if (device === undefined) throw new Error('The remote paired no device');
  await app.revokeDevice(device.id);
  await expect(rename.getByRole('alert')).toHaveText(
    'Needs pairing. It no longer accepts this app. Run porcelain pair on it and add the new link.',
    { timeout: 20_000 },
  );
  await expect(submit).toBeDisabled();
  await rename.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(rename).not.toBeAttached();
  await expect
    .poll(async () => (await remote.server.project()).name)
    .toBe(project.name);
});

for (const { source, checkouts } of [
  { source: 'local', checkouts: ['another-checkout', 'not-checked-out'] },
  { source: 'remote', checkouts: ['recorded'] },
] as const) {
  for (const checkout of checkouts) {
    test(`a ${source} PR source link uses its branch checkout with ${checkout} and survives reload`, async ({
      pairedPage: page,
      app,
      server,
      remote,
    }) => {
      const sourceServer = source === 'remote' ? remote.server : server;
      const inventory = await sourceServer.inventory();
      const project = await sourceServer.project();
      const main = project.worktrees.find((entry) => entry.main)?.path;
      if (!main) throw new Error('Missing source checkout');
      const fixture = await archiveFixture(main, { codeComment: true });
      if (source === 'remote')
        await addRemoteComputer(
          page,
          await app.remoteLink(),
          inventory.environment.name,
        );
      await page.setViewportSize({ width: 1440, height: 896 });
      await app.reload();
      const target = (await sourceServer.project()).worktrees.find(
        (entry) => entry.path === fixture.tree,
      );
      if (!target) throw new Error('Missing pull request checkout');
      const original = app.address().path;
      await page.getByRole('button', { name: /^Open PR #423/ }).click();
      const pull = page.getByRole('article', {
        name: 'Pull request #423',
        exact: true,
      });
      await expect(pull).toBeVisible();
      await expect.poll(() => app.address().path).toBe(original);
      let targetPath = fixture.tree;
      if (checkout !== 'recorded') {
        targetPath = fixture.relocateBranch(checkout);
        await expect
          .poll(
            async () =>
              (await sourceServer.project()).worktrees.find(
                (entry) => entry.path === fixture.tree,
              )?.branch,
          )
          .toBe('former-pr-checkout');
        await expect
          .poll(
            async () =>
              (await sourceServer.project()).worktrees.find(
                (entry) => entry.branch === 'archive-fixture',
              )?.path,
          )
          .toBe(checkout === 'another-checkout' ? targetPath : undefined);
        await app.reload();
        await expect(pull).toBeVisible();
      }
      if (checkout === 'not-checked-out') {
        await expect(
          pull.getByRole('button', { name: 'Open archive.txt:1', exact: true }),
        ).not.toBeAttached();
        await expect(pull).toContainText('A completed change.');
        return;
      }
      const current = (await sourceServer.project()).worktrees.find(
        (entry) => entry.path === targetPath,
      );
      if (!current) throw new Error('Missing current source checkout');
      const content = 'A completed change.';
      await pull
        .getByRole('button', { name: 'Open archive.txt:1', exact: true })
        .click();
      const expected = `${source === 'remote' ? `/remotes/${inventory.environmentId}` : ''}/${project.id}/${current.id}`;
      await expect.poll(() => app.address().path).toBe(expected);
      const sourceTab = page.getByRole('tab', {
        name: 'archive.txt',
        exact: true,
      });
      const sourceCode = page
        .getByRole('tabpanel', { name: 'archive.txt', exact: true })
        .getByRole('code')
        .filter({ hasText: content });
      await expect(sourceTab).toHaveAttribute('aria-selected', 'true');
      await expect(sourceCode).toBeVisible();
      await app.reload();
      await expect.poll(() => app.address().path).toBe(expected);
      await expect(sourceTab).toHaveAttribute('aria-selected', 'true');
      await expect(sourceCode).toBeVisible();
    });
  }
}
