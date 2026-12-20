import { expect, it } from 'vite-plus/test';
import {
  navigatorBranchParts,
  navigatorComputerNotices,
  navigatorGroupComputers,
  navigatorRowComputers,
} from './navigator-rows.ts';
import { emptyNavigatorFilter } from './worktree-navigator.ts';

const row = (
  key: string,
  environmentId: string,
  branch: string,
  environmentIcon: 'desktop' | 'laptop' | 'server' = 'desktop',
) => ({
  key,
  environmentId,
  environmentName: environmentId,
  environmentIcon,
  branch,
  detached: false,
});

it.each([
  ['feat/patient-intake-form', 'feat/', 'patient-intake-form', '-form'],
  [
    'fix/walkthrough-loading-state',
    'fix/',
    'walkthrough-loading-state',
    '-state',
  ],
  ['main', '', 'main', 'main'],
  ['fabio/experiment', '', 'fabio/experiment', 'experiment'],
  ['feat/', '', 'feat/', 'feat/'],
])('dims only a conventional prefix of %s', (name, prefix, slug, end) => {
  expect(navigatorBranchParts(name)).toEqual({ prefix, slug, end });
});

const computer = (
  environmentId: string,
  branches: readonly string[],
  environmentIcon: 'desktop' | 'laptop' | 'server' = 'desktop',
) => ({ environmentId, environmentIcon, branches });

it('names both computers of a colliding branch and marks only other computers otherwise', () => {
  const marks = navigatorRowComputers(
    [
      row('beelink/main', 'beelink', 'main'),
      row('mac/main', 'mac', 'main', 'laptop'),
      row('beelink/topic', 'beelink', 'feat/topic'),
      row('mac/other', 'mac', 'feat/other', 'laptop'),
    ],
    {
      primaryEnvironmentId: 'beelink',
      computers: [
        computer('beelink', ['main', 'feat/topic']),
        computer('mac', ['main', 'feat/other'], 'laptop'),
      ],
    },
  );
  expect(Object.fromEntries(marks)).toEqual({
    'beelink/main': { kind: 'name', name: 'beelink' },
    'mac/main': { kind: 'name', name: 'mac' },
    'mac/other': { kind: 'icon', name: 'mac', icon: 'laptop' },
  });
});

it('keeps a shared project’s marks when a search leaves rows from one computer', () => {
  const computers = navigatorGroupComputers(
    [
      { key: 'beelink/p', ...computer('beelink', ['main', 'fix/invoice']) },
      { key: 'mac/p', ...computer('mac', ['main', 'feat/invoice'], 'laptop') },
    ],
    emptyNavigatorFilter,
  );
  const marks = navigatorRowComputers(
    [
      row('mac/invoice', 'mac', 'feat/invoice', 'laptop'),
      row('mac/main', 'mac', 'main', 'laptop'),
    ],
    { primaryEnvironmentId: 'beelink', computers },
  );
  expect(Object.fromEntries(marks)).toEqual({
    'mac/invoice': { kind: 'icon', name: 'mac', icon: 'laptop' },
    'mac/main': { kind: 'name', name: 'mac' },
  });
  const narrowed = navigatorGroupComputers(
    [
      { key: 'beelink/p', ...computer('beelink', ['main']) },
      { key: 'mac/p', ...computer('mac', ['main'], 'laptop') },
    ],
    { ...emptyNavigatorFilter, environments: ['mac'] },
  );
  expect(
    navigatorRowComputers([row('mac/main', 'mac', 'main', 'laptop')], {
      primaryEnvironmentId: 'beelink',
      computers: narrowed,
    }).size,
  ).toBe(0);
});

it('marks nothing in a single-computer project and names remotes that share an icon', () => {
  expect(
    navigatorRowComputers(
      [row('a/main', 'a', 'main'), row('a/topic', 'a', 'topic')],
      { primaryEnvironmentId: 'a', computers: [computer('a', ['main'])] },
    ).size,
  ).toBe(0);
  const marks = navigatorRowComputers(
    [row('b/one', 'b', 'one', 'server'), row('c/two', 'c', 'two', 'server')],
    {
      primaryEnvironmentId: undefined,
      computers: [
        computer('b', ['one'], 'server'),
        computer('c', ['two'], 'server'),
      ],
    },
  );
  expect([...marks.values()].map((mark) => mark.kind)).toEqual([
    'name',
    'name',
  ]);
});

it('reports each offline or reconnecting computer once', () => {
  expect(
    navigatorComputerNotices(
      [
        { environmentId: 'mac', environmentName: 'Mac', saved: true },
        { environmentId: 'mac', environmentName: 'Mac', saved: true },
        { environmentId: 'beelink', environmentName: 'beelink', saved: false },
        { environmentId: 'nas', environmentName: 'nas', saved: false },
      ],
      'beelink',
    ),
  ).toEqual([
    { environmentId: 'mac', name: 'Mac', state: 'offline' },
    { environmentId: 'beelink', name: 'beelink', state: 'reconnecting' },
  ]);
});
