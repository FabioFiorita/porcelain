import { expect, it } from 'vite-plus/test';
import { chosenEnvironmentIcon } from './environment-icon.ts';

it('clears the choice when the desktop is picked, so the computer goes back to the default', () => {
  expect([
    chosenEnvironmentIcon('desktop'),
    chosenEnvironmentIcon('laptop'),
  ]).toEqual([null, 'laptop']);
});
