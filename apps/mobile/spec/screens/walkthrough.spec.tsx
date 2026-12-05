import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import WalkthroughTabRoute from '../../src/app/(tabs)/(walkthrough,changes,files,history)/walkthrough';
import { clipboardText } from '../native/expo-clipboard';
import { usePhoneScreen } from '../kit/screen';

describe('The Walkthrough tab on a phone', () => {
  const { show } = usePhoneScreen();

  it('says what still blocks the merge', async () => {
    await show(<WalkthroughTabRoute />);
    await expect
      .element(
        page.getByText('Not ready to merge: 1 check failing, 1 call open'),
      )
      .toBeVisible();
    await expect.element(page.getByText('0 of 1 decided')).toBeVisible();
  });

  it('records a product call, and Merge stops waiting for it', async () => {
    await show(<WalkthroughTabRoute />);
    await page.getByRole('button', { name: 'Choose Keep “friend”' }).click();
    await expect.element(page.getByText('1 of 1 decided')).toBeVisible();
    await expect
      .element(page.getByText('Merge waits for: 1 check failing.'))
      .toBeVisible();
  });

  it('copies a step for an agent', async () => {
    await show(<WalkthroughTabRoute />);
    await page
      .getByRole('button', { name: 'Copy step 1 for an agent' })
      .click();
    await expect.poll(clipboardText).toContain('Choose the fallback greeting');
  });
});
