import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import SettingsRoute from '../../src/app/(settings)/settings';
import { routerNavigations } from '../native/expo-router';
import { publishUpdate, updateRestarts } from '../native/expo-updates';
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

  it('gets a published update and restarts into it when asked', async () => {
    publishUpdate('offline');
    await show(<SettingsRoute />, { computer: 'no computer' });
    const check = page.getByRole('button', { name: 'Check for updates' });
    await check.click();
    await expect
      .element(page.getByText(/^Updates could not be checked/))
      .toBeVisible();
    publishUpdate('nothing');
    await check.click();
    await expect
      .element(page.getByText('Porcelain is up to date'))
      .toBeVisible();
    publishUpdate('update');
    await check.click();
    const restart = page.getByRole('button', { name: 'Restart to update' });
    await expect.element(restart).toBeVisible();
    expect(updateRestarts()).toBe(0);
    await restart.click();
    await expect.poll(updateRestarts).toBe(1);
  });
});
