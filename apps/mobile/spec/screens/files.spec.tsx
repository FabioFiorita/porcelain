import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import FilesTabRoute from '../../src/app/(tabs)/(walkthrough,changes,files,history)/files';
import FileRoute from '../../src/app/(tabs)/(walkthrough,changes,files,history)/file';
import { routerNavigations } from '../native/expo-router';
import { demoWorkspace, usePhoneScreen } from '../kit/screen';

describe('The Files tab on a phone', () => {
  const { show } = usePhoneScreen();

  it('opens a folder that has changes and the file inside it', async () => {
    await show(<FilesTabRoute />);
    await page
      .getByRole('button', { name: 'Expand src, contains changes' })
      .click();
    await page.getByRole('button', { name: /^Open src\/welcome\.ts/ }).click();
    expect(routerNavigations()).toEqual([
      {
        action: 'push',
        pathname: '/file',
        params: { path: 'src/welcome.ts', workspace: demoWorkspace },
      },
    ]);
  });

  it('reads Markdown rendered, and as source when asked', async () => {
    await show(<FileRoute />, {
      route: { params: { path: 'README.md', workspace: demoWorkspace } },
    });
    await expect
      .element(
        page.getByText('A small example project for exploring Porcelain.'),
      )
      .toBeVisible();
    await page.getByRole('button', { name: 'Show source' }).click();
    await expect.element(page.getByText('# Hello Garden')).toBeVisible();
  });
});
