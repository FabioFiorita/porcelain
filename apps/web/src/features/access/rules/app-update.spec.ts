import { expect, it } from 'vite-plus/test';
import { noUpdateMessage } from './app-update.ts';

it('says a build without an update feed updates by reinstalling, and only a feed with nothing newer is up to date', () => {
  expect([
    noUpdateMessage({ status: 'unavailable' }),
    noUpdateMessage({ status: 'idle' }),
  ]).toEqual([
    'This build updates by reinstalling; there is no update feed yet.',
    'Up to date',
  ]);
});
