import { disableRandomUUID } from '../kit/insecure-origin.ts';
import { expect, test } from './fixtures.ts';

test('a scripts-off HTML preview can follow repository links without crypto.randomUUID', async ({
  pairedPage: page,
  repo,
}) => {
  await page.evaluate(disableRandomUUID);
  await repo.write(
    'preview-source.html',
    '<h1 id="heading">Preview before clicking</h1><a href="preview-target.html">Open repository preview</a><script>document.getElementById("heading").textContent = "Page script ran"</script>',
  );
  await repo.write('preview-target.html', '<h1>Arrived at linked preview</h1>');
  await page.getByRole('button', { name: 'Side panel', exact: true }).click();
  await page.getByRole('tab', { name: 'Files', exact: true }).click();
  await page
    .getByRole('treeitem', { name: 'preview-source.html', exact: true })
    .click();

  const preview = (path: string) =>
    page
      .getByLabel(`${path} HTML preview`, { exact: true })
      .contentFrame()
      .getByLabel('Preview content', { exact: true })
      .contentFrame();
  const scripts = page.getByRole('switch', {
    name: "Run the page's scripts",
    exact: true,
  });
  const source = preview('preview-source.html');
  await expect(scripts).toBeChecked();
  await expect(
    source.getByRole('heading', { name: 'Page script ran', exact: true }),
  ).toBeVisible();
  await scripts.click();
  await expect(scripts).not.toBeChecked();

  const heading = source.getByRole('heading', {
    name: 'Preview before clicking',
    exact: true,
  });
  await expect(heading).toBeVisible();
  await source
    .getByRole('link', { name: 'Open repository preview', exact: true })
    .click();
  await expect(
    preview('preview-target.html').getByRole('heading', {
      name: 'Arrived at linked preview',
      exact: true,
    }),
  ).toBeVisible();
  await expect(scripts).not.toBeChecked();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(heading).toBeVisible();
});
