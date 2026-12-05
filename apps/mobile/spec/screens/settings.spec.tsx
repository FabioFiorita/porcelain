import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import SettingsRoute from '../../src/app/(settings)/settings';
import { routerNavigations } from '../native/expo-router';
import { usePhoneScreen } from '../kit/screen';

describe('Settings on a phone', () => {
  const { show } = usePhoneScreen();

  it('counts paired computers, and the demo pairs one', async () => {
    await show(<SettingsRoute />, { computer: 'no computer' });
    await expect
      .element(
        page.getByRole('button', { name: 'Computers, No computers paired' }),
      )
      .toBeVisible();
    await page.getByRole('button', { name: 'Try the demo' }).click();
    await expect
      .element(page.getByRole('button', { name: 'Computers, 1 paired' }))
      .toBeVisible();
  });

  it('opens each settings page on its own screen', async () => {
    await show(<SettingsRoute />);
    await page.getByRole('button', { name: /^General, / }).click();
    await page.getByRole('button', { name: /^Changes & Git, / }).click();
    await page.getByRole('button', { name: 'Computers, 1 paired' }).click();
    expect(routerNavigations()).toEqual([
      { action: 'push', pathname: '/general' },
      { action: 'push', pathname: '/reviews-git' },
      { action: 'push', pathname: '/computers' },
    ]);
  });

  it('closes from the top bar', async () => {
    await show(<SettingsRoute />);
    await page.getByRole('button', { name: 'Close Settings' }).click();
    expect(routerNavigations()).toEqual([{ action: 'back' }]);
  });
});
