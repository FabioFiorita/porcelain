import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import GeneralRoute from '../../src/app/(settings)/general';
import SettingsRoute from '../../src/app/(settings)/settings';
import { usePhoneScreen } from '../kit/screen';
import {
  answerNotificationPrompt,
  receivesPush,
} from '../native/expo-notifications';

describe('General settings on a phone', () => {
  const { show } = usePhoneScreen();

  it('wraps long lines until told otherwise, keeps the chosen settings, and Settings summarises them', async () => {
    await show(<GeneralRoute />);
    await expect
      .element(page.getByRole('button', { name: 'Long lines: Wrap, selected' }))
      .toBeVisible();
    await page.getByRole('button', { name: 'Theme: Dark' }).click();
    await page.getByRole('button', { name: 'Long lines: Scroll' }).click();
    await expect
      .element(page.getByRole('button', { name: 'Theme: Dark, selected' }))
      .toBeVisible();
    await expect
      .element(
        page.getByRole('button', { name: 'Long lines: Scroll, selected' }),
      )
      .toBeVisible();
    await show(<SettingsRoute />);
    await expect
      .element(page.getByRole('button', { name: /^General, / }))
      .toHaveAccessibleName('General, Dark theme · Scroll long lines');
  });

  it('stops the device receiving when notifications are turned off, and says when the device blocks them', async () => {
    const blocked = page.getByText(
      'Notifications from Porcelain are turned off on this device.',
    );
    const ready = page.getByRole('switch', {
      name: 'When a Walkthrough is ready',
    });
    answerNotificationPrompt(true);
    await show(<GeneralRoute />);
    await expect.element(ready).not.toBeChecked();
    await ready.click();
    await expect.element(ready).toBeChecked();
    await expect.element(blocked).not.toBeInTheDocument();
    await expect.poll(receivesPush).toBe(true);
    await ready.click();
    await expect.element(ready).not.toBeChecked();
    await expect.poll(receivesPush).toBe(false);
    answerNotificationPrompt(false);
    await ready.click();
    await expect.element(blocked).toBeVisible();
    await expect
      .element(page.getByRole('button', { name: 'Open Settings' }))
      .toBeVisible();
  });
});
