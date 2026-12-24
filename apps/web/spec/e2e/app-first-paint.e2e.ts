import { seedPreferences } from '../kit/settings.ts';
import { expect, test } from './fixtures.ts';

test('a browser set to dark opens dark before the app has loaded', async ({
  pairedPage,
}) => {
  await pairedPage.emulateMedia({ colorScheme: 'light' });
  await seedPreferences(pairedPage, { appearance: 'dark' });
  await pairedPage.route('**/src/main.tsx*', (route) => route.abort());
  await pairedPage.reload();
  await expect(pairedPage.locator('html')).toHaveClass('dark');
  await expect(pairedPage.locator('meta[name="theme-color"]')).toHaveAttribute(
    'content',
    '#161618',
  );
  await expect(pairedPage.locator('#root')).toBeEmpty();
});
