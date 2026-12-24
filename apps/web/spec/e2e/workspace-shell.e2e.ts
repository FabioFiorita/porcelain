import { closeSettings } from '../kit/settings.ts';
import { expect, test } from './fixtures.ts';
import { documentTabIsRevealed } from '../kit/workspace-shell.ts';

for (const width of [1440, 414]) {
  test(`the worktree navigator keeps a manually scrolled position when reopened at ${width}px`, async ({
    pairedPage: page,
    repo,
    app,
  }) => {
    await page.setViewportSize({ width, height: 260 });
    for (let index = 1; index <= 8; index++) {
      await repo.worktree(`position-${index}`);
    }
    await app.reload();
    const navigator = page.getByRole('navigation', {
      name: 'Projects and worktrees',
      exact: true,
    });
    const toggle = () => page.keyboard.press('ControlOrMeta+b');
    if (width === 414)
      await page
        .getByRole('button', { name: 'Toggle Sidebar', exact: true })
        .click();
    const selected = navigator.getByRole('button', {
      name: /, 1 uncommitted file, Current$/,
    });
    const row = navigator.getByRole('button', { name: /^position-4, / });
    await expect(selected).toBeVisible();
    await expect(row).toBeAttached();
    const bounds = await navigator.boundingBox();
    if (!bounds) throw new Error('The worktree navigator is missing');
    await page.mouse.move(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2,
    );
    await page.mouse.wheel(0, 90);
    await expect(selected).not.toBeInViewport();
    await expect(row).toBeInViewport();
    const relativeTop = async () => {
      const card = await row.boundingBox();
      const pane = await navigator.boundingBox();
      if (!card || !pane) throw new Error('The worktree card is missing');
      return card.y - pane.y;
    };
    const before = await relativeTop();

    if (width === 414) {
      await navigator
        .getByRole('searchbox', { name: 'Search worktrees', exact: true })
        .hover();
      await expect(page.getByRole('tooltip')).toHaveCount(0);
      await page.keyboard.press('Escape');
    } else {
      await toggle();
    }
    await expect(navigator).not.toBeAttached();
    await toggle();
    await expect(row).toBeInViewport();
    await expect.poll(relativeTop).toBeCloseTo(before, 0);
    await expect(selected).not.toBeInViewport();

    if (width === 1440) {
      const statuses = await app.holdWorktreeStatus();
      statuses.arm();
      await app.reload();
      await expect(row).toBeInViewport();
      await expect(selected).not.toBeAttached();
      await expect.poll(relativeTop).toBeCloseTo(before, 0);
      statuses.release();
      await expect(selected).toBeAttached();
      await expect.poll(relativeTop).toBeCloseTo(before, 0);
      await expect(selected).not.toBeInViewport();
    }
  });
}

for (const preferred of [220, 420]) {
  test(`the navigator keeps a deliberate ${preferred}px width across resize and temporary constraints`, async ({
    pairedPage: page,
  }) => {
    await page.setViewportSize({ width: 3440, height: 900 });
    const navigator = page.getByRole('navigation', {
      name: 'Projects and worktrees',
      exact: true,
    });
    const separator = page.getByRole('separator', {
      name: 'Worktree navigator and document panes',
      exact: true,
    });
    await expect(navigator).toBeVisible();
    const handle = await separator.boundingBox();
    const panel = await navigator.boundingBox();
    if (!handle || !panel)
      throw new Error('Navigator resize handle is missing');
    await page.mouse.move(handle.x + handle.width / 2, handle.y + 100);
    await page.mouse.down();
    await page.mouse.move(
      panel.x + preferred + handle.width / 2,
      handle.y + 100,
      {
        steps: 8,
      },
    );
    await page.mouse.up();
    await expect
      .poll(async () => (await navigator.boundingBox())?.width ?? 0)
      .toBeCloseTo(preferred, 0);
    for (const width of [900, 1100, 3440, 800, 3440]) {
      await page.setViewportSize({ width, height: 900 });
      if (width === 800 && preferred === 420) {
        await expect
          .poll(async () => (await navigator.boundingBox())?.width ?? 0)
          .toBeLessThan(420);
      } else {
        await expect
          .poll(async () => (await navigator.boundingBox())?.width ?? 0)
          .toBeCloseTo(preferred, 0);
      }
    }
    await separator.focus();
    await separator.press('Home');
    await expect
      .poll(async () => (await navigator.boundingBox())?.width ?? 0)
      .toBeCloseTo(220, 0);
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.setViewportSize({ width: 3440, height: 900 });
    await expect
      .poll(async () => (await navigator.boundingBox())?.width ?? 0)
      .toBeCloseTo(220, 0);
  });
}

test('worktrees are reachable from the keyboard: back to the last one, by name, and with the arrows in the sidebar', async ({
  pairedPage: page,
  repo,
  server,
  app,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await repo.worktree('alpha-topic');
  await repo.worktree('beta-topic');
  await repo.write('beta-topic.txt', 'A file with a similar name\n');
  await app.reload();
  const project = await server.project();
  const addressOf = (branch: string) =>
    `/${project.id}/${project.worktrees.find((entry) => entry.branch === branch)?.id}`;
  const navigator = page.getByRole('navigation', {
    name: 'Projects and worktrees',
    exact: true,
  });
  const row = (branch: string) =>
    navigator.getByRole('button', { name: new RegExp(`^${branch},`) });
  const search = page.getByRole('combobox', {
    name: 'Find a file by name',
    exact: true,
  });
  const options = page.getByRole('option');

  await row('alpha-topic').click();
  await expect.poll(() => app.address().path).toBe(addressOf('alpha-topic'));
  await page.keyboard.press('ControlOrMeta+p');
  await expect(options.first()).toHaveAccessibleName(/^Worktree main, /);
  await search.press('Enter');
  await expect.poll(() => app.address().path).toBe(addressOf('main'));

  await page.keyboard.press('ControlOrMeta+p');
  await search.fill('beta-topic');
  await expect(options).toHaveCount(2);
  await expect(options.first()).toHaveAccessibleName('beta-topic.txt');
  await search.press('ArrowDown');
  await search.press('Enter');
  await expect.poll(() => app.address().path).toBe(addressOf('beta-topic'));

  await row('main').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(row('main')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(
    navigator.getByRole('button', { name: /^Collapse / }),
  ).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(
    navigator.getByRole('searchbox', { name: 'Search worktrees', exact: true }),
  ).toBeFocused();
});

test('the plain address reopens the last worktree with the sidebar as it was left, and deleting that worktree stays in its project', async ({
  pairedPage: page,
  repo,
  server,
  app,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await repo.worktree('first-topic');
  await repo.worktree('last-topic');
  await app.reload();
  const project = await server.project();
  const idOf = (branch: string) =>
    project.worktrees.find((entry) => entry.branch === branch)?.id;
  const main = project.worktrees.find((entry) => entry.main)?.id;
  const navigator = page.getByRole('navigation', {
    name: 'Projects and worktrees',
    exact: true,
  });
  const separator = page.getByRole('separator', {
    name: 'Worktree navigator and document panes',
    exact: true,
  });
  const width = async () => (await navigator.boundingBox())?.width ?? 0;
  const last = `/${project.id}/${idOf('last-topic')}`;

  await navigator.getByRole('button', { name: /^last-topic,/ }).click();
  await expect.poll(() => app.address().path).toBe(last);
  await separator.focus();
  await separator.press('End');
  await expect.poll(width).toBeCloseTo(420, 0);
  await navigator.getByRole('button', { name: /^Collapse / }).click();
  await app.open('/');
  await expect.poll(() => app.address().path).toBe(last);
  await expect(
    navigator.getByRole('button', { name: /^Expand / }),
  ).toBeVisible();
  await expect.poll(width).toBeCloseTo(420, 0);

  await page.keyboard.press('ControlOrMeta+b');
  await expect(navigator).not.toBeAttached();
  await app.reload();
  await expect(
    page.getByRole('button', { name: 'Toggle Sidebar', exact: true }),
  ).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('ControlOrMeta+b');

  await navigator.getByRole('button', { name: /^Expand / }).click();
  const dialog = page.getByRole('alertdialog', {
    name: 'Delete last-topic?',
    exact: true,
  });
  const startDeletion = async () => {
    await navigator
      .getByRole('button', { name: /^last-topic,/ })
      .click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Delete', exact: true }).click();
  };
  await startDeletion();
  await dialog
    .getByRole('button', { name: 'Open Settings', exact: true })
    .click();
  await page.getByRole('button', { name: /^Use these settings/ }).click();
  await expect(
    page.getByRole('button', { name: /^Use these settings/ }),
  ).not.toBeAttached();
  await closeSettings(page);
  await startDeletion();
  await dialog
    .getByRole('button', { name: 'Review deletion', exact: true })
    .click();
  await dialog.getByRole('switch', { name: /^I understand the risk/ }).click();
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(() => app.address().path).toBe(`/${project.id}/${main}`);
});

for (const width of [900, 1100]) {
  test(`crowded document tabs stay reachable through the document menu at ${width}px`, async ({
    pairedPage: page,
    repo,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const paths = [
      'first-document-with-a-long-name.md',
      'second-document-with-a-long-name.md',
      'third-document-with-a-long-name.md',
    ] as const;
    for (const path of paths) {
      await repo.write(path, `# ${path}\n`);
      await page.keyboard.press('ControlOrMeta+p');
      await page
        .getByRole('combobox', { name: 'Find a file by name', exact: true })
        .fill(path);
      await page.getByRole('option', { name: path, exact: true }).click();
      await expect(
        page.getByRole('heading', { name: path, exact: true }).first(),
      ).toBeVisible();
      await expect(
        page.getByRole('tab', { name: path, exact: true }),
      ).toHaveAttribute('aria-selected', 'true');
    }
    const tabs = page.getByRole('tablist', {
      name: 'Open documents',
      exact: true,
    });
    await tabs.getByRole('tab', { name: 'Walkthrough', exact: true }).click();
    const list = page.getByRole('button', {
      name: 'Open document list',
      exact: true,
    });
    await expect(list).toBeVisible();
    await list.click();
    for (const path of paths) {
      await expect(
        page.getByRole('menuitemradio', { name: path, exact: true }),
      ).toBeVisible();
    }
    await expect(
      page.getByRole('menuitemradio', { name: 'Walkthrough', exact: true }),
    ).toHaveAttribute('aria-checked', 'true');
    await page
      .getByRole('menuitemradio', { name: paths[0], exact: true })
      .click();
    const selected = tabs.getByRole('tab', { name: paths[0], exact: true });
    await expect(selected).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('menu')).not.toBeVisible();
    await expect
      .poll(() => selected.evaluate(documentTabIsRevealed))
      .toBe(true);
    await selected.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Pin', exact: true }).click();
    await expect(
      selected.getByRole('button', { name: `Unpin ${paths[0]}`, exact: true }),
    ).toBeVisible();
    await list.focus();
    await list.press('ArrowDown');
    const last = page.getByRole('menuitemradio', {
      name: paths[2],
      exact: true,
    });
    await page
      .getByRole('menu', { name: 'Open document list', exact: true })
      .press('End');
    await expect(last).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(
      tabs.getByRole('tab', { name: paths[2], exact: true }),
    ).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('menu')).not.toBeVisible();
    await tabs
      .getByRole('button', { name: `Close ${paths[2]}`, exact: true })
      .click();
    await expect(
      tabs.getByRole('tab', { name: paths[2], exact: true }),
    ).not.toBeAttached();
    await selected.click({ button: 'right' });
    await page.getByRole('menuitem', { name: /^Open to the side/ }).click();
    await expect(
      page
        .getByRole('region', { name: 'Right pane', exact: true })
        .getByRole('tab', { name: paths[0], exact: true }),
    ).toHaveAttribute('aria-selected', 'true');
  });
}
