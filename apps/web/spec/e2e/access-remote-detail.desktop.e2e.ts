import { closeSettings } from '../kit/settings.ts';
import { expect, test, type Page } from './fixtures.ts';
import { replaceEditorContent } from '../kit/editor.ts';

async function openRemotes(page: Page) {
  await page
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Settings sections', exact: true })
    .getByRole('button', { name: 'Computers', exact: true })
    .click();
}

async function openComputer(page: Page, name: string) {
  const row = page.getByRole('listitem', { name, exact: true });
  await expect(row.getByRole('button', { name: /^Open / })).toBeVisible();
  await row.getByRole('button', { name: /^Open / }).click();
}

for (const entry of ['list', 'direct']) {
  test(`Forget from ${entry} detail restores list focus and Escape returns to the workspace`, async ({
    pairedPage: page,
    app,
    remote,
  }) => {
    const inventory = await remote.server.inventory();
    const workspace = page.url();
    await openRemotes(page);
    await page
      .getByRole('textbox', { name: 'Pairing link', exact: true })
      .fill(await app.remoteLink());
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    if (entry === 'direct') {
      await expect(
        page.getByRole('listitem', {
          name: inventory.environment.name,
          exact: true,
        }),
      ).toBeVisible();
      await closeSettings(page);
      await expect(page).toHaveURL(workspace);
      await app.follow(`/settings/computers/${inventory.environmentId}`);
    } else await openComputer(page, inventory.environment.name);
    await page
      .getByRole('button', { name: 'Forget on this app', exact: true })
      .click();
    await expect(
      page
        .getByRole('list', { name: 'Computers', exact: true })
        .getByRole('listitem'),
    ).toHaveCount(1);
    await expect(
      page.getByRole('region', { name: 'Computers list', exact: true }),
    ).toBeFocused();
    await page.keyboard.press('Escape');
    await expect
      .poll(() => app.address().path)
      .toBe(new URL(workspace).pathname);
  });
}

test('direct detail URLs recover a missing computer and explain the local effect of Forget', async ({
  pairedPage: page,
  app,
  remote,
}) => {
  const inventory = await remote.server.inventory();
  await app.follow('/settings/computers/not-saved');
  await expect(
    page.getByText(
      'This computer is no longer saved on this app. Return to Computers to add it again.',
      { exact: true },
    ),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/settings\/computers$/);
  await page
    .getByRole('textbox', { name: 'Pairing link', exact: true })
    .fill(await app.remoteLink());
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await openComputer(page, inventory.environment.name);
  await expect(
    page.getByRole('group', { name: 'Overview', exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 480, height: 800 });
  const explanation = page.getByText(
    'Removes this computer from this app and ends this app’s access to it. Other devices keep their access.',
    { exact: true },
  );
  await expect(explanation).toBeVisible();
  await expect
    .poll(() =>
      explanation.evaluate(
        (element) => element.clientHeight >= element.scrollHeight,
      ),
    )
    .toBe(true);
});

test('a computer detail uses its identity, reloads directly, and Back and the breadcrumb preserve list scroll and focus', async ({
  pairedPage: page,
  app,
  remote,
}) => {
  const inventory = await remote.server.inventory();
  const name = inventory.environment.name;
  await openRemotes(page);
  const link = await app.remoteLink();
  await page.setViewportSize({ width: 1100, height: 360 });
  await page
    .getByRole('textbox', { name: 'Pairing link', exact: true })
    .fill(link);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const row = page.getByRole('listitem', { name, exact: true });
  await expect(row).toBeVisible();
  await expect(row).toContainText(inventory.environmentId.slice(0, 8));
  await expect(
    row.getByRole('button', { name: /Forget|Update/ }),
  ).not.toBeAttached();
  const list = page.getByRole('region', {
    name: 'Computers list',
    exact: true,
  });
  await row.getByRole('button', { name: /^Open / }).focus();
  await list.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await row.getByRole('button', { name: /^Open / }).scrollIntoViewIfNeeded();
  const scroll = await list.evaluate((element) => element.scrollTop);
  await expect
    .poll(() => list.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  await openComputer(page, name);
  const detail = `/settings/computers/${inventory.environmentId}`;
  await expect(page).toHaveURL(new RegExp(`${detail}$`));
  await expect(
    page.getByRole('navigation', { name: 'breadcrumb', exact: true }),
  ).toContainText(name);
  await page.keyboard.press('Escape');
  await expect(row.getByRole('button', { name: /^Open / })).toBeFocused();
  await expect
    .poll(() => list.evaluate((element) => element.scrollTop))
    .toBe(scroll);
  await openComputer(page, name);
  await page
    .getByRole('navigation', { name: 'breadcrumb', exact: true })
    .getByRole('button', { name: 'Computers', exact: true })
    .click();
  await expect(row.getByRole('button', { name: /^Open / })).toBeFocused();
  await openComputer(page, name);
  await page.goBack();
  await expect(row.getByRole('button', { name: /^Open / })).toBeFocused();
  await page.goForward();
  await expect(page).toHaveURL(new RegExp(`${detail}$`));
  await page.goBack();
  await expect(row.getByRole('button', { name: /^Open / })).toBeFocused();
  await app.follow(detail);
  await expect(page.getByText('Online', { exact: true })).toBeVisible();
  const reconnect = await app.holdRemoteInventory(link);
  reconnect.arm();
  try {
    await app.reload();
    await reconnect.requested;
    await expect(page).toHaveURL(new RegExp(`${detail}$`));
    await expect(
      page.getByText(inventory.environmentId, { exact: true }),
    ).not.toBeVisible();
    await page.getByRole('button', { name: 'Details', exact: true }).click();
    await expect(
      page.getByText(inventory.environmentId, { exact: true }),
    ).toBeVisible();
  } finally {
    reconnect.release();
  }
  await expect(page.getByText(/Renaming and changing the icon/)).toBeVisible();
  await expect(
    page.getByText(inventory.environmentId, { exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/settings\/computers$/);
});

test('Computers and outage links open the exact computer, saved offline details are stale, and settings leave the current review intact', async ({
  pairedPage: page,
  app,
  remote,
}) => {
  const inventory = await remote.server.inventory();
  const name = inventory.environment.name;
  const workspace = page.url();
  await openRemotes(page);
  const link = await app.remoteLink();
  const origin = new URL(link).origin;
  await page
    .getByRole('textbox', { name: 'Pairing link', exact: true })
    .fill(link);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await openComputer(page, name);
  await expect(page.getByText('Online', { exact: true })).toBeVisible();
  await closeSettings(page);
  await expect(page).toHaveURL(workspace);
  await page
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name, exact: true }),
  ).not.toBeAttached();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Settings sections', exact: true })
    .getByRole('button', { name: 'Computers', exact: true })
    .click();
  await openComputer(page, name);
  const detail = `/settings/computers/${inventory.environmentId}`;
  await expect(page).toHaveURL(new RegExp(`${detail}$`));
  await page.goBack();
  await expect(page).toHaveURL(/\/settings\/computers$/);
  await page.goBack();
  await expect(page).toHaveURL(workspace);
  await page.goForward();
  await expect(page).toHaveURL(/\/settings\/computers$/);
  await page.goForward();
  await expect(page).toHaveURL(new RegExp(`${detail}$`));
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/settings\/computers$/);
  await closeSettings(page);
  await expect(page).toHaveURL(workspace);
  const restore = await app.failRemoteStatus(link);
  try {
    await app.reload();
    await page
      .getByRole('button', { name: 'Toggle Sidebar', exact: true })
      .click();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page
      .getByRole('navigation', { name: 'Settings sections', exact: true })
      .getByRole('button', { name: 'Computers', exact: true })
      .click();
    await openComputer(page, name);
    await expect(page).toHaveURL(new RegExp(`${detail}$`));
    await expect(page.getByText('Offline', { exact: true })).toBeVisible();
    await expect(page.getByText(/Saved details · Stale/)).toBeVisible();
    await page.getByRole('button', { name: 'Details', exact: true }).click();
    await expect(
      page
        .getByRole('group', { name: 'Overview', exact: true })
        .getByText(origin, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(inventory.environmentId, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /^Update / }),
    ).not.toBeAttached();
    await app.reload();
    await expect(page).toHaveURL(new RegExp(`${detail}$`));
    await expect(page.getByText('Offline', { exact: true })).toBeVisible();
    await expect(
      page.getByText(/Other devices keep their access/),
    ).toBeVisible();
    const project = await remote.server.project();
    await app.follow(
      `/remotes/${inventory.environmentId}/${project.id}/${project.worktrees[0]?.id ?? ''}`,
    );
    await expect(
      page
        .getByRole('button', { name: 'Computer settings', exact: true })
        .last(),
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'Computer settings', exact: true })
      .last()
      .click();
    await expect(page).toHaveURL(new RegExp(`${detail}$`));
  } finally {
    await restore();
  }
});

test('forgetting from detail protects an unsavable remote draft and succeeds after discarding it, ending its access there', async ({
  pairedPage: page,
  app,
  remote,
}) => {
  const inventory = await remote.server.inventory();
  const project = await remote.server.project();
  await openRemotes(page);
  await page
    .getByRole('textbox', { name: 'Pairing link', exact: true })
    .fill(await app.remoteLink());
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await openComputer(page, inventory.environment.name);
  await expect(page.getByText('Online', { exact: true })).toBeVisible();
  const worktree = project.worktrees.find((item) => item.main);
  const workspace = `/remotes/${inventory.environmentId}/${project.id}/${worktree?.id ?? ''}`;
  await app.follow(workspace);
  await page.getByRole('button', { name: 'Side panel', exact: true }).click();
  await page.getByRole('tab', { name: 'Files', exact: true }).click();
  const readme = remote.repo.readme.path;
  await page
    .getByRole('treeitem', { name: readme, exact: true })
    .click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Open file', exact: true }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const editor = page.getByRole('textbox', { name: readme, exact: true });
  await expect(editor).toBeVisible();
  const disk = 'A newer change on the remote disk\n';
  const notices = app.holdLive();
  await remote.repo.write(readme, disk);
  await replaceEditorContent(editor, 'Keep this unsaved remote draft');
  await expect(
    page.getByText('Not saving: changed on disk', { exact: true }),
  ).toBeVisible();
  notices.release();
  await page
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();
  const openComputerFromSidebar = async () => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page
      .getByRole('navigation', { name: 'Settings sections', exact: true })
      .getByRole('button', { name: 'Computers', exact: true })
      .click();
    await openComputer(page, inventory.environment.name);
  };
  await openComputerFromSidebar();
  await expect(
    page.getByRole('button', { name: 'Forget on this app', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Forget on this app', exact: true })
    .press('Enter');
  await expect(page.getByRole('alert')).toHaveText(
    'Save or discard unsaved file drafts before disconnecting.',
  );
  await expect(page).toHaveURL(
    new RegExp(`/settings/computers/${inventory.environmentId}$`),
  );
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('listitem', {
      name: inventory.environment.name,
      exact: true,
    }),
  ).toBeVisible();
  await closeSettings(page);
  await expect(page).toHaveURL(new RegExp(`${workspace}\\?`));
  await expect(editor).toHaveText('Keep this unsaved remote draft');
  await expect
    .poll(async () => (await remote.server.text(readme)).text)
    .toBe(disk);
  await page.getByRole('button', { name: 'Reload', exact: true }).click();
  await expect(editor).not.toBeAttached();
  await expect(page.getByText(disk.trim(), { exact: true })).toBeVisible();
  await expect
    .poll(async () =>
      (await remote.server.devices()).map((device) => device.label),
    )
    .toContain('Remote computer');
  await page
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .click();
  await openComputerFromSidebar();
  await page
    .getByRole('button', { name: 'Forget on this app', exact: true })
    .press('Enter');
  await expect(page).toHaveURL(/\/settings\/computers$/);
  await expect(
    page
      .getByRole('list', { name: 'Computers', exact: true })
      .getByRole('listitem'),
  ).toHaveCount(1);
  await expect
    .poll(async () =>
      (await remote.server.devices()).map((device) => device.label),
    )
    .not.toContain('Remote computer');
  await expect
    .poll(async () => (await remote.server.text(readme)).text)
    .toBe(disk);
});

for (const status of ['online', 'offline']) {
  for (const activation of ['click', 'keyboard']) {
    test(`Escape immediately returns from ${status} computer detail opened by ${activation}`, async ({
      pairedPage: page,
      app,
      remote,
    }) => {
      const inventory = await remote.server.inventory();
      const name = inventory.environment.name;
      await openRemotes(page);
      const link = await app.remoteLink();
      await page
        .getByRole('textbox', { name: 'Pairing link', exact: true })
        .fill(link);
      await page.getByRole('button', { name: 'Add', exact: true }).click();
      const row = page
        .getByRole('listitem', { name, exact: true })
        .getByRole('button', { name: /^Open / });
      await expect(row).toBeVisible();
      const restore =
        status === 'offline' ? await app.failRemoteStatus(link) : undefined;
      try {
        if (status === 'offline') await app.reload();
        await expect(row).toBeVisible();
        if (activation === 'click') await row.click();
        else {
          await row.focus();
          await expect(row).toBeFocused();
          await page.keyboard.press('Enter');
        }
        await expect(page).toHaveURL(
          new RegExp(`/settings/computers/${inventory.environmentId}$`),
        );
        await page.keyboard.press('Escape');
        await expect(page).toHaveURL(/\/settings\/computers$/);
        await expect(row).toBeFocused();
        await row.click();
        await expect(
          page.getByRole('dialog', { name: 'Settings', exact: true }),
        ).toBeFocused();
        await expect(
          page
            .getByRole('group', { name: 'Overview', exact: true })
            .getByText(status === 'online' ? 'Online' : 'Offline', {
              exact: true,
            }),
        ).toBeVisible();
      } finally {
        await restore?.();
      }
    });
  }
}

test('a healthy remote survives failed status probes and foreground, then reconnects after transport loss', async ({
  pairedPage: page,
  app,
  remote,
  live,
}) => {
  const inventory = await remote.server.inventory();
  const link = await app.remoteLink();
  const host = new URL(link).host;
  const sessions: { closed: boolean; frames: number }[] = [];
  page.on('websocket', (socket) => {
    if (new URL(socket.url()).host !== host) return;
    const session = { closed: false, frames: 0 };
    sessions.push(session);
    socket.on('close', () => {
      session.closed = true;
    });
    socket.on('framereceived', () => {
      session.frames++;
    });
  });
  await openRemotes(page);
  await page
    .getByRole('textbox', { name: 'Pairing link', exact: true })
    .fill(link);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const row = page.getByRole('listitem', {
    name: inventory.environment.name,
    exact: true,
  });
  await expect(row).toContainText('Online');
  await expect
    .poll(() => sessions.some((session) => session.frames > 0))
    .toBe(true);
  const original = sessions[0];
  if (!original) throw new Error('No live remote session');
  const restore = await app.failRemoteStatus(link);
  try {
    const rejected = app.remoteStatusFailure(link);
    const frames = original.frames;
    await app.foreground();
    await rejected;
    await expect.poll(() => original.frames).toBeGreaterThan(frames);
    await expect(row).toContainText('Online');
    await expect.poll(() => sessions.length).toBe(1);
    await expect.poll(() => original.closed).toBe(false);
    await app.foreground();
    await expect(row).toContainText('Online');
    await expect.poll(() => sessions.length).toBe(1);
  } finally {
    await restore();
  }
  live.drop();
  live.restore();
  await expect.poll(() => sessions.length).toBe(2);
  await expect.poll(() => sessions[1]?.frames ?? 0).toBeGreaterThan(0);
  await expect(row).toContainText('Online');
  await expect.poll(() => original.closed).toBe(true);
  await openComputer(page, inventory.environment.name);
  await page
    .getByRole('button', { name: 'Forget on this app', exact: true })
    .click();
  await expect(row).not.toBeAttached();
  await expect.poll(() => sessions[1]?.closed).toBe(true);
});

test('an open remote review and its file tree stay visible while live updates reconnect', async ({
  pairedPage: page,
  app,
  remote,
  live,
}) => {
  const inventory = await remote.server.inventory();
  const project = await remote.server.project();
  const link = await app.remoteLink();
  await openRemotes(page);
  await page
    .getByRole('textbox', { name: 'Pairing link', exact: true })
    .fill(link);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await openComputer(page, inventory.environment.name);
  const worktree = project.worktrees.find((item) => item.main);
  if (!worktree) throw new Error('The remote has no main worktree');
  await app.follow(
    `/remotes/${inventory.environmentId}/${project.id}/${worktree.id}`,
  );
  const review = page.getByRole('region', {
    name: 'Review content',
    exact: true,
    includeHidden: true,
  });
  await expect(review).toBeVisible();
  await page.getByRole('button', { name: 'Side panel', exact: true }).click();
  await page.getByRole('tab', { name: 'Files', exact: true }).click();
  const readme = page.getByRole('treeitem', {
    name: remote.repo.readme.path,
    exact: true,
  });
  await expect(readme).toBeVisible();

  const tickets = (await remote.server.liveTicketHits()).length;
  live.drop();
  try {
    await expect
      .poll(async () => (await remote.server.liveTicketHits()).length)
      .toBeGreaterThan(tickets);
    await expect(review).toBeVisible();
    await expect(readme).toBeVisible();
  } finally {
    live.restore();
  }
});

test('a dropped computer keeps the focused editor and refreshes the workspace on return', async ({
  pairedPage: page,
  app,
  remote,
}) => {
  await remote.repo.worktree('reconnect-topic');
  const inventory = await remote.server.inventory();
  const project = await remote.server.project();
  const link = await app.remoteLink();
  await openRemotes(page);
  await page
    .getByRole('textbox', { name: 'Pairing link', exact: true })
    .fill(link);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await openComputer(page, inventory.environment.name);
  await expect(page.getByText('Online', { exact: true })).toBeVisible();
  const worktree = project.worktrees.find((item) => item.main);
  if (!worktree) throw new Error('The remote has no main worktree');
  await page.setViewportSize({ width: 1440, height: 900 });
  await app.follow(
    `/remotes/${inventory.environmentId}/${project.id}/${worktree.id}`,
  );

  const review = page.getByRole('region', {
    name: 'Review content',
    exact: true,
  });
  await expect(review).toBeVisible();
  await page.keyboard.press('Alt+1');
  const readme = remote.repo.readme.path;
  const file = page.getByRole('treeitem', { name: readme, exact: true });
  await file.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Open file', exact: true }).click();
  const tab = page.getByRole('tab', { name: readme, exact: true });
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const editor = page.getByRole('textbox', { name: readme, exact: true });
  await expect(editor).toBeVisible();
  const done = page.getByRole('button', { name: 'Done', exact: true });
  const draft = 'Keep this draft during the outage';
  const disk = (await remote.server.text(readme)).text;
  const url = page.url();

  const clockStart = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time: clockStart });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await replaceEditorContent(editor, draft);

  const indicator = page
    .getByRole('navigation', { name: 'Projects and worktrees', exact: true })
    .getByRole('status')
    .filter({ hasText: `${inventory.environment.name} reconnecting` });
  const outage = await app.dropRemoteComputer(link);
  try {
    await expect(done).toBeDisabled();
    await expect(done).toHaveAccessibleDescription('Computer is offline');
    await expect(
      page.getByRole('button', { name: 'Git actions', exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole('button', { name: 'Commit', exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole('button', { name: 'Create file or folder', exact: true }),
    ).toBeDisabled();
    await page.clock.runFor(500);
    await outage.healthFailure;
    await expect(indicator).toHaveCount(0);
    await page.clock.runFor(1499);
    await expect(indicator).toHaveCount(0);
    await page.clock.runFor(1);
    await expect(indicator).toHaveCount(1);
    await page.clock.runFor(1000);
    await editor.press('ControlOrMeta+s');
    await expect(review).toBeVisible();
    await expect(file).toBeVisible();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(editor).toHaveText(draft);
    await expect(
      page.getByText('Unsaved changes', { exact: true }),
    ).toBeVisible();
    await expect(page).toHaveURL(url);
    await expect
      .poll(async () => (await remote.server.text(readme)).text)
      .toBe(disk);
    await remote.repo.write(
      'arrived-during-outage.txt',
      'Written while disconnected\n',
    );
  } finally {
    await outage.restore();
    await page.clock.resume();
  }
  await expect(indicator).toHaveCount(0);
  await expect(
    page.getByRole('treeitem', {
      name: 'arrived-during-outage.txt',
      exact: true,
    }),
  ).toBeVisible();
  await expect(editor).toHaveText(draft);
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect(done).toBeEnabled();
  await expect(page).toHaveURL(url);
});

test('a rename confirmed after the computer drops keeps the real file in the tree', async ({
  pairedPage: page,
  app,
  remote,
}) => {
  const inventory = await remote.server.inventory();
  const project = await remote.server.project();
  const link = await app.remoteLink();
  await openRemotes(page);
  await page
    .getByRole('textbox', { name: 'Pairing link', exact: true })
    .fill(link);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await openComputer(page, inventory.environment.name);
  await expect(page.getByText('Online', { exact: true })).toBeVisible();
  const worktree = project.worktrees.find((item) => item.main);
  if (!worktree) throw new Error('The remote has no main worktree');
  await page.setViewportSize({ width: 1440, height: 900 });
  await app.follow(
    `/remotes/${inventory.environmentId}/${project.id}/${worktree.id}`,
  );
  await page
    .getByRole('navigation', { name: 'Side panel', exact: true })
    .getByRole('button', { name: 'Files', exact: true })
    .click();
  const readme = remote.repo.readme.path;
  const row = (name: string) =>
    page.getByRole('treeitem', { name, exact: true });
  await row(readme).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Rename', exact: true }).click();
  const rename = page.getByRole('textbox', { name: /^Rename / });
  await expect(rename).toBeFocused();
  await rename.fill('Renamed.md');
  const before = (await remote.server.text(readme)).text;

  const outage = await app.dropRemoteComputer(link);
  try {
    await outage.healthFailure;
    await expect(
      page.getByRole('button', { name: 'Create file or folder', exact: true }),
    ).toBeDisabled();
    await rename.press('Enter');
    await expect(row(readme)).toBeVisible();
    await expect(row('Renamed.md')).toHaveCount(0);
  } finally {
    await outage.restore();
  }
  await expect(row(readme)).toBeVisible();
  await expect(row('Renamed.md')).toHaveCount(0);
  await expect
    .poll(async () => (await remote.server.text(readme)).text)
    .toBe(before);
});

test('a Git action that Git allows says the computer is offline when the computer drops with the Git menu open', async ({
  pairedPage: page,
  app,
  remote,
}) => {
  const inventory = await remote.server.inventory();
  const project = await remote.server.project();
  const link = await app.remoteLink();
  await openRemotes(page);
  await page
    .getByRole('textbox', { name: 'Pairing link', exact: true })
    .fill(link);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await openComputer(page, inventory.environment.name);
  await expect(page.getByText('Online', { exact: true })).toBeVisible();
  const worktree = project.worktrees.find((item) => item.main);
  if (!worktree) throw new Error('The remote has no main worktree');
  await page.setViewportSize({ width: 1440, height: 900 });
  await app.follow(
    `/remotes/${inventory.environmentId}/${project.id}/${worktree.id}`,
  );
  await page.getByRole('button', { name: 'Git actions', exact: true }).click();
  const stash = page.getByRole('menuitem', { name: /^Stash changes/ });
  await expect(stash).not.toHaveAttribute('aria-disabled');

  const outage = await app.dropRemoteComputer(link);
  try {
    await outage.healthFailure;
    await expect(stash).toHaveAttribute('aria-disabled', 'true');
    await stash.hover();
    await expect(page.getByRole('tooltip')).toHaveText(
      'Set aside local changes Computer is offline',
    );
  } finally {
    await outage.restore();
  }
});
