import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import WalkthroughTabRoute from '../../src/app/(tabs)/(walkthrough,changes,files,history)/walkthrough';
import { WalkthroughStepScreen } from '../../src/features/walkthroughs';
import { clipboardText } from '../native/expo-clipboard';
import { demoWorkspace, usePhoneScreen } from '../kit/screen';

describe('The Walkthrough tab on a phone', () => {
  const { show } = usePhoneScreen();
  it('says what still blocks the merge', async () => {
    await show(<WalkthroughTabRoute />);
    await expect
      .element(
        page.getByText('Not ready to merge: 1 check failing, 1 decision open'),
      )
      .toBeVisible();
    await expect
      .element(page.getByRole('button', { name: 'Start' }))
      .toBeVisible();
  });
});

describe('A Walkthrough step on a phone', () => {
  const { show } = usePhoneScreen();
  const step = (number: number) => (
    <WalkthroughStepScreen workspace={demoWorkspace} step={String(number)} />
  );

  it('records a call', async () => {
    await show(step(1));
    await page.getByRole('button', { name: 'Choose Keep “friend”' }).click();
    await expect
      .element(page.getByText('Decided: Keep “friend”'))
      .toBeVisible();
  });

  it('marks a finished step’s files reviewed', async () => {
    await show(step(1));
    await page.getByRole('button', { name: 'Mark 1 file reviewed' }).click();
    await expect
      .element(
        page.getByRole('button', { name: 'Unmark src/welcome.ts reviewed' }),
      )
      .toBeVisible();
  });

  it('copies a step for an agent', async () => {
    await show(step(1));
    await page
      .getByRole('button', { name: 'Copy this step for an agent' })
      .click();
    await expect.poll(clipboardText).toContain('Choose the fallback greeting');
  });
});
