import { documentTabGlyph, expect, test } from './fixtures.ts';

test('document tabs use one Tab stop per pane and activate on demand', async ({
  pairedPage: page,
  repo,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await repo.write('second.txt', 'Second pane content\n');
  for (const path of [repo.readme.path, 'second.txt']) {
    await page.keyboard.press('ControlOrMeta+p');
    await page
      .getByRole('combobox', { name: 'Find a file by name', exact: true })
      .fill(path);
    await page.getByRole('option', { name: path, exact: true }).click();
    await expect(
      page.getByRole('tab', { name: path, exact: true }),
    ).toHaveAttribute('aria-selected', 'true');
  }
  await page
    .getByRole('tab', { name: 'second.txt', exact: true })
    .click({ button: 'right' });
  await page.getByRole('menuitem', { name: /^Open to the side/ }).click();

  const left = page.getByRole('region', { name: 'Left pane', exact: true });
  const right = page.getByRole('region', { name: 'Right pane', exact: true });
  const review = left.getByRole('tab', { name: 'Walkthrough', exact: true });
  const readme = left.getByRole('tab', { name: repo.readme.path, exact: true });
  const leftSecond = left.getByRole('tab', { name: 'second.txt', exact: true });
  const rightSecond = right.getByRole('tab', {
    name: 'second.txt',
    exact: true,
  });
  await expect(rightSecond).toBeFocused();
  await left
    .getByRole('button', { name: 'Toggle Sidebar', exact: true })
    .focus();
  await page.keyboard.press('Tab');
  await expect(leftSecond).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(review).toBeFocused();
  await expect(leftSecond).toHaveAttribute('aria-selected', 'true');
  await expect(rightSecond).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(leftSecond).toBeFocused();
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(readme).toHaveAttribute('aria-selected', 'true');
  await expect(readme).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    left.getByRole('button', { name: 'Open document list', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(readme).toBeFocused();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(leftSecond).toHaveAttribute('aria-selected', 'true');
  await expect(leftSecond).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(readme).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(readme).toHaveAttribute('aria-selected', 'true');
  await expect(
    left.getByRole('tabpanel', { name: repo.readme.path, exact: true }),
  ).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Space');
  await expect(review).toHaveAttribute('aria-selected', 'true');

  await page.keyboard.press('ArrowRight');
  await expect(readme).toBeFocused();
  await page.keyboard.press('Shift+F10');
  await page
    .getByRole('menuitem', { name: /^Close(?:\s|$)/ })
    .filter({ hasNotText: /Close pane|Close others|Close unpinned/ })
    .press('Enter');
  await expect(readme).not.toBeAttached();
  await expect(review).toBeFocused();

  await rightSecond.focus();
  await page.keyboard.press('Alt+w');
  await expect(right).not.toBeAttached();
  await expect(
    page.getByRole('tab', { name: 'Walkthrough', exact: true }),
  ).toBeFocused();
});

test('Alt+W keeps the permanent Walkthrough tab active beside a file', async ({
  pairedPage: page,
  app,
  repo,
}) => {
  await app.open(`${app.address().path}?entry=file:${repo.readme.path}`);
  const tabs = page.getByRole('tablist', {
    name: 'Open documents',
    exact: true,
  });
  const file = tabs.getByRole('tab', { name: repo.readme.path, exact: true });
  await expect(file).toHaveAttribute('aria-selected', 'true');
  const permanent = tabs.getByRole('tab', { name: 'Walkthrough', exact: true });
  await permanent.click();
  await expect
    .poll(() => new URLSearchParams(app.address().query).get('entry'))
    .toBe('review');
  const address = page.url();
  await page.keyboard.press('Alt+w');
  await expect(permanent).toHaveAttribute('aria-selected', 'true');
  await expect(file).toHaveAttribute('aria-selected', 'false');
  await expect(page).toHaveURL(address);
  await file.click();
  await page.keyboard.press('Alt+w');
  await expect(file).not.toBeAttached();
  await expect(permanent).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Alt+w');
  await expect(permanent).toHaveAttribute('aria-selected', 'true');
});

test('closed tabs come back in place, and Close others comes back in one step', async ({
  pairedPage: page,
  repo,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const paths = ['first.txt', 'second.txt', 'third.txt'];
  for (const path of paths) await repo.write(path, `${path}\n`);
  for (const path of paths) {
    await page.keyboard.press('ControlOrMeta+p');
    await page
      .getByRole('combobox', { name: 'Find a file by name', exact: true })
      .fill(path);
    await page.getByRole('option', { name: path, exact: true }).click();
    await expect(
      page.getByRole('tab', { name: path, exact: true }),
    ).toBeFocused();
  }
  const tabs = page
    .getByRole('tablist', { name: 'Open documents', exact: true })
    .getByRole('tab');
  const tab = (path: string) =>
    page.getByRole('tab', { name: path, exact: true });
  await tab('second.txt').click({ button: 'right' });
  await page
    .getByRole('menuitem', { name: 'Close others', exact: true })
    .click();
  await expect(tabs).toHaveText(['Walkthrough', 'second.txt']);
  await tab('second.txt').click({ button: 'right' });
  await page.getByRole('menuitem', { name: /^Reopen closed tab/ }).click();
  await expect(tabs).toHaveText(['Walkthrough', ...paths]);
  await expect(tab('third.txt')).toBeFocused();

  await tab('second.txt').click();
  await page.keyboard.press('Alt+w');
  await expect(tabs).toHaveText(['Walkthrough', 'first.txt', 'third.txt']);
  await page.keyboard.press('Alt+Shift+t');
  await expect(tabs).toHaveText(['Walkthrough', ...paths]);
  await expect(tab('second.txt')).toHaveAttribute('aria-selected', 'true');
  await tab('second.txt').click({ button: 'right' });
  await expect(
    page.getByRole('menuitem', { name: /^Reopen closed tab/ }),
  ).toBeDisabled();
});

for (const entry of ['handoff', 'walkthrough']) {
  test(`an old ${entry} link lands on the one Walkthrough tab`, async ({
    pairedPage: page,
    app,
  }) => {
    await app.open(`${app.address().path}?entry=${entry}`);
    const tabs = page.getByRole('tablist', {
      name: 'Open documents',
      exact: true,
    });
    await expect(tabs.getByRole('tab')).toHaveText(['Walkthrough']);
    await expect(
      tabs.getByRole('tab', { name: 'Walkthrough', exact: true }),
    ).toHaveAttribute('aria-selected', 'true');
    await expect
      .poll(() => new URLSearchParams(app.address().query).get('entry'))
      .toBe('review');
  });
}

test('a branch diff identifies its comparison beside the source tab', async ({
  pairedPage: page,
  app,
  repo,
  server,
}) => {
  const path = repo.readme.path;
  await repo.branch('invoice-export');
  await repo.switch('invoice-export');
  await repo.write(path, '# Invoice export\n');
  await repo.commit('Document invoice export');
  await expect.poll(async () => (await server.branchChanges()).commits).toBe(1);

  const workspace = app.address().path;
  await app.open(`${workspace}?entry=branch:${path}`);
  const tabs = page.getByRole('tablist', {
    name: 'Open documents',
    exact: true,
  });
  await expect(
    page.getByRole('group', { name: 'Branch comparison', exact: true }),
  ).toBeVisible();

  await page.keyboard.press('ControlOrMeta+p');
  await page
    .getByRole('combobox', { name: 'Find a file by name', exact: true })
    .fill(path);
  await page.getByRole('option', { name: path, exact: true }).click();
  const source = tabs.getByRole('tab', { name: path, exact: true });
  await expect(source).toHaveAttribute('aria-selected', 'true');
  await expect(source).toBeFocused();
  const diffName = `${path} · branch diff`;
  const diff = tabs.getByRole('tab', { name: diffName, exact: true });
  await expect(diff).toBeVisible();
  await expect
    .poll(
      async () => {
        const [sourceGlyph, diffGlyph] = await Promise.all([
          source.evaluate(documentTabGlyph),
          diff.evaluate(documentTabGlyph),
        ]);
        return Boolean(sourceGlyph && diffGlyph && sourceGlyph !== diffGlyph);
      },
      { message: 'The source and branch diff show different file icons' },
    )
    .toBe(true);

  await page.keyboard.press('ArrowLeft');
  await expect(diff).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(diff).toHaveAttribute('aria-selected', 'true');
  await expect(source).toHaveAttribute('aria-selected', 'false');

  await page
    .getByRole('button', { name: 'Open document list', exact: true })
    .click();
  await expect(
    page.getByRole('menuitemradio', { name: diffName, exact: true }),
  ).toBeVisible();
});
