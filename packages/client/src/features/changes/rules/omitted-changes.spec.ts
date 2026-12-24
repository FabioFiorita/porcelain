import { expect, it } from 'vite-plus/test';
import { shownChangesText } from './omitted-changes.ts';

it('says how many of all changes are shown only when some were left out', () => {
  expect(shownChangesText(2000, 3000)).toBe('2,000 of 5,000 changes shown');
  expect(shownChangesText(12, undefined)).toBeUndefined();
});
