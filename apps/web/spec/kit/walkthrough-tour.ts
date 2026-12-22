import type { page as browserPage } from 'vite-plus/test/browser';

type Page = typeof browserPage;

const named = (title: string) => title.replaceAll('.', '\\.');

export async function openStep(page: Page, title: string) {
  await page
    .getByRole('tab', {
      name: new RegExp(`^Go to step \\d+: .*${named(title)}`),
    })
    .click();
  return page.getByRole('article', {
    name: new RegExp(`^Step \\d+: .*${named(title)}`),
  });
}

export const openScreen = (page: Page, screen: 'Overview' | 'Wrap-up') =>
  page.getByRole('tab', { name: screen, exact: true }).click();

export const showView = (step: ReturnType<Page['getByRole']>, name: RegExp) =>
  step.getByRole('tab', { name }).click();
