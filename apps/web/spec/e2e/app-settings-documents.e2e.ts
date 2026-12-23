import { closeSettings } from '../kit/settings.ts';
import { expect, test } from './fixtures.ts';

for (const section of ['devices', 'integrations']) {
  test(`old ${section} links redirect to This computer, and Close opens the workspace`, async ({
    pairedPage,
    app,
  }) => {
    await app.follow(`/settings/${section}`);
    await expect(pairedPage).toHaveURL(/\/settings\/computers\/this-computer$/);
    const settings = pairedPage.getByRole('dialog', {
      name: 'Settings',
      exact: true,
    });
    await expect(
      settings.getByText('Pair a device', { exact: true }),
    ).toBeVisible();
    await closeSettings(settings.page());
    await expect(pairedPage).not.toHaveURL(/\/settings/);
    await expect(
      pairedPage.getByRole('region', { name: 'Review content', exact: true }),
    ).toBeVisible();
  });
}
