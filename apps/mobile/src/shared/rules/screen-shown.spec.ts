import { expect, it } from 'vite-plus/test';
import { shownUnderSheets } from './screen-shown';

const filesTab = (stack: string[]) => ({
  name: '(tabs)',
  state: {
    type: 'tab',
    index: 1,
    routes: [
      {
        key: 'changes-tab',
        name: '(changes)',
        state: { routes: [{ key: 'changes', name: 'changes' }] },
      },
      {
        key: 'files-tab',
        name: '(files)',
        state: {
          type: 'stack',
          index: stack.length - 1,
          routes: stack.map((name) => ({ key: name, name })),
        },
      },
    ],
  },
});

const app = (routes: { name: string }[]) => ({
  type: 'stack',
  index: routes.length - 1,
  routes,
});

it('shows the selected tab root on its own', () => {
  expect(shownUnderSheets(app([filesTab(['files'])]), 'files')).toBe(true);
});

it('keeps the tab root drawn under a sheet', () => {
  expect(
    shownUnderSheets(
      app([filesTab(['files']), { name: 'file-action' }]),
      'files',
    ),
  ).toBe(true);
});

it('hides a tab root covered by a screen in its own tab', () => {
  expect(shownUnderSheets(app([filesTab(['files', 'file'])]), 'files')).toBe(
    false,
  );
});

it('hides the roots of the other tabs', () => {
  expect(
    shownUnderSheets(
      app([filesTab(['files']), { name: 'file-action' }]),
      'changes',
    ),
  ).toBe(false);
});
