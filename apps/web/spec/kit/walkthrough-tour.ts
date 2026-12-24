import type { page as browserPage } from 'vite-plus/test/browser';

type Page = typeof browserPage;

const named = (title: string) => title.replaceAll('.', '\\.');

export async function openStep(page: Page, title: string) {
  const toggle = page
    .getByRole('group', { name: 'Step navigation', exact: true })
    .getByRole('button', { name: /^Step \d+ of \d+$/, expanded: false });
  const step = page
    .getByRole('navigation', { name: 'Steps', exact: true })
    .getByRole('button', {
      name: new RegExp(`^Step \\d+: .*${named(title)}`),
    });
  await page
    .getByRole('heading', { name: 'Before you merge', exact: true })
    .or(page.getByRole('button', { name: /^Next step/ }))
    .first()
    .findElement();
  if (toggle.query()) await toggle.click();
  await step.click();
  return page.getByRole('article', { name: new RegExp(named(title)) });
}
