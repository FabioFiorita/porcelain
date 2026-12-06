import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import ComputersRoute from '../../src/app/(settings)/computers';
import { routerNavigations } from '../native/expo-router';
import { demoComputer, usePhoneScreen } from '../kit/screen';

describe('Computers on a phone', () => {
  const { show } = usePhoneScreen();

  it('says when no computer is paired, and adds one', async () => {
    await show(<ComputersRoute />, { computer: 'no computer' });
    await expect.element(page.getByText('No computers paired.')).toBeVisible();
    await page.getByRole('button', { name: 'Add computer' }).click();
    expect(routerNavigations()).toEqual([
      { action: 'navigate', pathname: '/pair-computer' },
    ]);
  });

  it('shows a paired computer online and opens it', async () => {
    await show(<ComputersRoute />);
    await expect.element(page.getByText('Online')).toBeVisible();
    await page
      .getByRole('button', { name: 'Open This computer, Demo computer' })
      .click();
    expect(routerNavigations()).toEqual([
      {
        action: 'push',
        pathname: '/computer',
        params: { environmentId: demoComputer },
      },
    ]);
  });

  it('forgets a computer', async () => {
    await show(<ComputersRoute />);
    await page.getByRole('button', { name: 'Forget Demo computer' }).click();
    await expect.element(page.getByText('No computers paired.')).toBeVisible();
  });
});
