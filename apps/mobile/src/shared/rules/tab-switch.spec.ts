import { expect, it } from 'vite-plus/test';
import { tabSwitch } from './tab-switch';

const tabs = {
  name: '(tabs)',
  state: {
    key: 'navigator:tabs',
    type: 'tab',
    index: 2,
    routes: [
      { name: '(walkthrough)' },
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
  expect(tabSwitch(app(0, [tabs]), 'changes')).toEqual([
    {
      type: 'JUMP_TO',
      payload: { name: '(changes)' },
      target: 'navigator:tabs',
    },
  ]);
});

it('closes Settings or a sheet above the tabs before selecting the tab', () => {
  expect(tabSwitch(app(1, [tabs, { name: '(settings)' }]), 'history')).toEqual([
    {
      type: 'POP_TO',
      payload: { name: '(tabs)' },
      target: 'navigator:app',
    },
    {
      type: 'JUMP_TO',
      payload: { name: '(history)' },
      target: 'navigator:tabs',
    },
  ]);
});

it('does nothing before the tabs have mounted', () => {
  expect(tabSwitch(undefined, 'files')).toEqual([]);
  expect(tabSwitch(app(0, [{ name: '(tabs)' }]), 'files')).toEqual([]);
});
