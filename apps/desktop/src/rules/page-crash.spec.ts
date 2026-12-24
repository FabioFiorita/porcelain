import { expect, it } from 'vite-plus/test';
import { recordPageCrash } from './page-crash.ts';

it('stops reloading a page that keeps crashing, and starts over once it holds', () => {
  const first = recordPageCrash([], 0);
  const second = recordPageCrash(first.crashes, 10_000);
  const third = recordPageCrash(second.crashes, 20_000);
  expect([first.next, second.next, third.next]).toEqual([
    'reload',
    'reload',
    'ask',
  ]);
  expect(recordPageCrash(third.crashes, 90_000)).toEqual({
    crashes: [90_000],
    next: 'reload',
  });
});
