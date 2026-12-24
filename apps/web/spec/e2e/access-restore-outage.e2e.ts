import { expect, test } from './fixtures.ts';

test('a reload while the server cannot answer keeps the address and shows the workspace again when the connection returns', async ({
  app,
  failures,
}) => {
  failures.console(/Could not reach Porcelain to restore this browser session/);
  const opened = await app.open(await app.link('this'));
  await opened.getByRole('button', { name: 'Side panel', exact: true }).click();
  await opened.getByRole('tab', { name: 'Files', exact: true }).click();
  await expect(
    opened.getByRole('tab', { name: 'Files', selected: true, exact: true }),
  ).toBeVisible();
  const workspace = app.address().path;
  const outage = await app.failSessionRestore();

  await app.reload();

  await expect(
    opened.getByText('Could not display the workspace.', { exact: true }),
  ).toBeVisible();
  await expect(
    opened.getByRole('heading', {
      name: 'This browser is not paired',
      exact: true,
    }),
  ).not.toBeAttached();
  await expect.poll(() => app.address().path).toBe(workspace);

  await outage.end();

  await expect(
    opened.getByRole('region', { name: 'Review content', exact: true }),
  ).toBeVisible();
  await expect.poll(() => app.address().path).toBe(workspace);
  await opened.getByRole('button', { name: 'Side panel', exact: true }).click();
  await expect(
    opened.getByRole('tab', { name: 'Files', selected: true, exact: true }),
  ).toBeVisible();
});

test('the pairing page opened while the server cannot answer does not claim the browser is unpaired and opens the workspace when the connection returns', async ({
  pairedPage,
  app,
  failures,
}) => {
  failures.console(/Could not reach Porcelain to restore this browser session/);
  const outage = await app.failSessionRestore();

  await app.open('/pair');

  await expect(
    pairedPage.getByText('Could not display the workspace.', { exact: true }),
  ).toBeVisible();
  await expect(
    pairedPage.getByRole('heading', {
      name: 'This browser is not paired',
      exact: true,
    }),
  ).not.toBeAttached();

  await outage.end();

  await expect(
    pairedPage.getByRole('region', { name: 'Review content', exact: true }),
  ).toBeVisible();
  await expect.poll(() => app.address().path).not.toBe('/pair');
});

test('one refused request does not sign out a browser the server still accepts', async ({
  pairedPage,
  app,
  failures,
}) => {
  failures.console(/RequestError: Authentication required/);
  await pairedPage
    .getByRole('button', { name: 'Side panel', exact: true })
    .click();
  const refusal = await app.refuseNextFolderRead();

  await pairedPage.getByRole('tab', { name: 'Files', exact: true }).click();

  await expect.poll(() => refusal.checked()).toBe(200);
  await pairedPage
    .getByRole('button', { name: 'Try again', exact: true })
    .click();
  await expect(pairedPage.getByRole('treeitem').first()).toBeVisible();
  await expect(
    pairedPage.getByRole('heading', {
      name: 'This browser is not paired',
      exact: true,
    }),
  ).not.toBeAttached();
});
