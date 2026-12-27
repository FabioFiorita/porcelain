import { expect, it } from 'vite-plus/test';
import {
  bareLaunch,
  lastPlaceHref,
  readLastPlace,
  shownTab,
  writeLastPlace,
  type LastPlace,
} from './last-place';

const workspace = JSON.stringify(['computer', 'project', 'worktree']);
const place = (
  tab: LastPlace['tab'],
  pushed: boolean,
): LastPlace & { file: NonNullable<LastPlace['file']> } => ({
  tab,
  restarted: false,
  file: { workspace, path: 'src/a b&c.ts', line: 350, pushed },
});

it('a saved place comes back as it was written', () => {
  expect(readLastPlace(writeLastPlace(place('files', true)))).toEqual(
    place('files', true),
  );
});

it.each([null, '', '{}', '{"tab":"reviews"}'])(
  'a saved place reading %s is ignored',
  (saved) => {
    expect(readLastPlace(saved)).toBeUndefined();
  },
);

it('only a file that was open over the tree opens again over the tree', () => {
  const href = lastPlaceHref(place('files', true));
  const [path, query] = href.split('?');
  expect(path).toBe('/(tabs)/(files)/file');
  expect(Object.fromEntries(new URLSearchParams(query))).toEqual({
    path: 'src/a b&c.ts',
    workspace,
  });
  expect(lastPlaceHref(place('files', false))).toBe('/(tabs)/(files)/files');
  expect(lastPlaceHref(place('changes', false))).toBe(
    '/(tabs)/(changes)/changes',
  );
});

it('the shown tab is found under an open sheet, and before the tabs have a state', () => {
  const files = {
    index: 1,
    routes: [{ name: 'files' }, { name: 'file' }],
  };
  const tabs = {
    index: 2,
    routes: [
      { name: '(walkthrough)' },
      { name: '(changes)' },
      { name: '(files)', state: files },
      { name: '(history)' },
    ],
  };
  expect(
    shownTab({
      routes: [
        {
          name: '__root',
          state: {
            index: 1,
            routes: [{ name: '(tabs)', state: tabs }, { name: '(settings)' }],
          },
        },
      ],
    }),
  ).toEqual({ tab: 'files', top: 'file' });
  expect(shownTab({ routes: [{ name: '(tabs)' }] })).toEqual({
    tab: 'walkthrough',
    top: undefined,
  });
  expect(shownTab(undefined).tab).toBe('walkthrough');
});

it.each([
  '/',
  'porcelain:///',
  'porcelain.dev://',
  'porcelain.dev://expo-development-client/?url=http%3A%2F%2F10.0.2.2%3A8081',
])('%s is a launch without a destination', (path) => {
  expect(bareLaunch(path)).toBe(true);
});

it.each([
  '/(tabs)/(files)/files',
  '/settings',
  '/open/pair',
  'porcelain://settings',
])('%s keeps its own destination', (path) => {
  expect(bareLaunch(path)).toBe(false);
});
