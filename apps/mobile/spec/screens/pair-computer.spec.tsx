import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import PairComputerRoute from '../../src/app/(settings)/pair-computer';
import { routerNavigations } from '../native/expo-router';
import { usePhoneScreen } from '../kit/screen';

describe('Pairing a computer on a phone', () => {
  const { show } = usePhoneScreen();

  it('waits for a pairing link before it pairs', async () => {
    await show(<PairComputerRoute />, { computer: 'no computer' });
    await expect
      .element(page.getByRole('button', { name: 'Pair' }))
      .toBeDisabled();
  });

  it('explains a link that is not a pairing link, and stays open', async () => {
    await show(<PairComputerRoute />, { computer: 'no computer' });
    await page
      .getByRole('textbox', { name: 'Pairing link' })
      .fill('https://example.com/not-a-pairing-link');
    await page.getByRole('button', { name: 'Pair' }).click();
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'Paste the whole link porcelain pair printed, starting with http.',
      );
    expect(routerNavigations()).toEqual([]);
  });

  it('opens the camera to scan a QR code', async () => {
    await show(<PairComputerRoute />, { computer: 'no computer' });
    await page.getByRole('button', { name: 'Scan QR code' }).click();
    expect(routerNavigations()).toEqual([
      { action: 'push', pathname: '/scan-pairing-link' },
    ]);
  });
});
