import { expect, test } from './fixtures.tsx';

const image = (color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="${color}"/></svg>\n`;
const source = (color: string) =>
  `data:image/svg+xml;base64,${btoa(image(color))}`;

test('a changed image shows before and after, uncommitted and in its commit', async ({
  repo,
  render,
  server,
}) => {
  await repo.write('.gitattributes', '*.svg binary\n');
  await repo.write('logo.svg', image('teal'));
  await repo.commit('Add a logo');
  await repo.write('logo.svg', image('orange'));
  const app = await render.route('/');
  const version = (name: string) =>
    app.page.getByRole('img', { name: `${name}: logo.svg`, exact: true });
  await expect
    .element(app.page.getByRole('tab', { name: 'Walkthrough', exact: true }))
    .toBeVisible();
  await app.navigate(`${app.location().split('?')[0]}?entry=all-changes`);
  await expect
    .element(version('Before'))
    .toHaveAttribute('src', source('teal'));
  await expect
    .element(version('After'))
    .toHaveAttribute('src', source('orange'));

  await repo.commit('Recolor the logo');
  const oid = (await server.commits()).commits[0]?.oid ?? '';
  await repo.write('logo.svg', image('navy'));
  await app.navigate(`${app.location().split('?')[0]}?entry=commit:${oid}`);
  await expect
    .element(version('Before'))
    .toHaveAttribute('src', source('teal'));
  await expect
    .element(version('After'))
    .toHaveAttribute('src', source('orange'));
});
