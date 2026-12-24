import { expect, type Page } from '@playwright/test';

export async function keepManualWalkthroughs(page: Page, project: string) {
  const question = page.getByRole('dialog', {
    name: `Who starts a Walkthrough for ${project}?`,
    exact: true,
  });
  await expect(
    question.getByRole('radio', { name: 'Manual', exact: true }),
  ).toBeChecked();
  await question.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(question).not.toBeAttached();
}
