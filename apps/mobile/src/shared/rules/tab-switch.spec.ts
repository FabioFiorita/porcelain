import { expect, it } from 'vite-plus/test';
import { tabSwitch } from './tab-switch';

const tabs = {
  name: '(tabs)',
  state: {
    key: 'navigator:tabs',
    type: 'tab',
    index: 2,
    routes: [
      {
        name: '(walkthrough)',
        state: {
          key: 'navigator:walkthrough',
          type: 'stack',
          index: 1,
          routes: [{ name: 'walkthrough' }, { name: 'walkthrough-step' }],
        },
      },
      { name: '(changes)' },
      {
        name: '(files)',
        state: {
          key: 'navigator:files',
          type: 'stack',
          index: 1,
          routes: [{ name: 'files' }, { name: 'file' }],
        },
      },
    ],
  },
};

const app = (index: number, routes: { name: string }[]) => ({
  key: 'navigator:root',
  type: 'stack',
  index: 0,
  routes: [
    {
      name: '__root',
      state: { key: 'navigator:app', type: 'stack', index, routes },
    },
  ],
});

it('selects the tab without touching the screens open inside it', () => {
  expect(tabSwitch(app(0, [tabs]), 'walkthrough', 'where-it-was')).toEqual({
    kind: 'switch',
    actions: [
      {
        type: 'JUMP_TO',
        payload: { name: '(walkthrough)' },
        target: 'navigator:tabs',
      },
    ],
  });
});

it('lands on the tab root when asked, as re-tapping the tab does', () => {
  expect(tabSwitch(app(0, [tabs]), 'walkthrough', 'tab-root')).toEqual({
    kind: 'switch',
    actions: [
      {
        type: 'JUMP_TO',
        payload: { name: '(walkthrough)' },
        target: 'navigator:tabs',
      },
      { type: 'POP_TO_TOP', target: 'navigator:walkthrough' },
    ],
  });
  expect(tabSwitch(app(0, [tabs]), 'changes', 'tab-root')).toEqual({
    kind: 'switch',
    actions: [
      {
        type: 'JUMP_TO',
        payload: { name: '(changes)' },
        target: 'navigator:tabs',
      },
    ],
  });
});

it('leaves the tabs alone while Settings or a sheet covers them', () => {
  expect(
    tabSwitch(
      app(1, [tabs, { name: '(settings)' }]),
      'history',
      'where-it-was',
    ),
  ).toEqual({ kind: 'covered' });
});

it('reports the tabs as not mounted before navigation is ready', () => {
  expect(tabSwitch(undefined, 'files', 'where-it-was')).toEqual({
    kind: 'unmounted',
  });
  expect(
    tabSwitch(app(0, [{ name: '(tabs)' }]), 'files', 'where-it-was'),
  ).toEqual({ kind: 'unmounted' });
});
