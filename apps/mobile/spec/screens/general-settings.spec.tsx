import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import GeneralRoute from '../../src/app/(settings)/general';
import SettingsRoute from '../../src/app/(settings)/settings';
import { usePhoneScreen } from '../kit/screen';

describe('General settings on a phone', () => {
  const { show } = usePhoneScreen();

  it('keeps the chosen theme and line wrapping, and Settings summarises them', async () => {
    await show(<GeneralRoute />);
    await page.getByRole('button', { name: 'Theme: Dark' }).click();
    await page.getByRole('button', { name: 'Long lines: Wrap' }).click();
    await expect
      .element(page.getByRole('button', { name: 'Theme: Dark, selected' }))
      .toBeVisible();
    await expect
      .element(page.getByRole('button', { name: 'Long lines: Wrap, selected' }))
      .toBeVisible();
    await show(<SettingsRoute />);
    await expect
      .element(page.getByRole('button', { name: /^General, / }))
      .toHaveAccessibleName('General, Dark theme · Wrap long lines');
  });
});
