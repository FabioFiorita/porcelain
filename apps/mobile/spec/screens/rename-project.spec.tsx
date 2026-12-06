import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import RenameProjectRoute from '../../src/app/rename-project';
import { routerNavigations } from '../native/expo-router';
import { demoComputer, usePhoneScreen } from '../kit/screen';

const helloGarden = {
  params: {
    environmentId: demoComputer,
    projectId: 'f5dd81bf-c039-4345-927a-e55315a50029',
  },
};

describe('Renaming a project on a phone', () => {
  const { show } = usePhoneScreen();

  it('offers the current name, and the demo explains it cannot rename', async () => {
    await show(<RenameProjectRoute />, {
      computer: 'demo',
      route: helloGarden,
    });
    const name = page.getByRole('textbox', { name: 'Name' });
    await expect.element(name).toHaveValue('Hello Garden');
    await name.fill('Garden');
    await page.getByRole('button', { name: 'Rename' }).click();
    await expect
      .element(
        page.getByText(
          'This action needs a connected computer and is unavailable in the demo.',
        ),
      )
      .toBeVisible();
    expect(routerNavigations()).toEqual([]);
  });

  it('will not rename to a blank name', async () => {
    await show(<RenameProjectRoute />, {
      computer: 'demo',
      route: helloGarden,
    });
    await page.getByRole('textbox', { name: 'Name' }).fill('   ');
    await expect
      .element(page.getByRole('button', { name: 'Rename' }))
      .toBeDisabled();
  });
});
