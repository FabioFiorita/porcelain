import { paintedPage } from '../kit/settings.ts';
import { expect, test } from './fixtures.ts';

test('a browser set to dark opens dark before the app has loaded', async ({
  app,
  pairedPage,
}) => {
  await pairedPage.emulateMedia({ colorScheme: 'light' });
  await pairedPage.evaluate(() =>
    localStorage.setItem(
      'porcelain.prototype.preferences',
      JSON.stringify({ appearance: 'dark' }),
    ),
  );
  await app.failAppStart();
  await pairedPage.reload();
  await expect
    .poll(() => paintedPage(pairedPage))
    .toEqual({ ink: 'rgb(255, 255, 255)', text: '' });
});
