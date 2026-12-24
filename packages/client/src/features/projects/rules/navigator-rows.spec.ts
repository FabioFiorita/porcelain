import { expect, it } from 'vite-plus/test';
import {
  navigatorBranchParts,
  navigatorComputerNotices,
  navigatorComputerSections,
  navigatorGroupComputers,
  navigatorRowSubtitle,
  navigatorWalkthroughState,
} from './navigator-rows.ts';
import { emptyNavigatorFilter } from './worktree-navigator.ts';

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

const row = (key: string, environmentId: string) => ({
  key,
  environmentId,
  environmentName: environmentId === 'mac' ? 'Mac' : environmentId,
});

it('splits a shared project into one labelled section per computer, this computer first and then by name', () => {
  const computers = navigatorGroupComputers(
    [
      { key: 'beelink/p', environmentId: 'beelink' },
      { key: 'mac/p', environmentId: 'mac' },
    ],
    emptyNavigatorFilter,
  );
  const rows = [
    row('mac/main', 'mac'),
    row('beelink/main', 'beelink'),
    row('mac/topic', 'mac'),
  ];
  const shown = (primary?: string) =>
    navigatorComputerSections(rows, computers, primary).map(
      ({ label, rows }) => [label, rows.map(({ key }) => key)],
    );
  expect(shown()).toEqual([
    ['beelink', ['beelink/main']],
    ['Mac', ['mac/main', 'mac/topic']],
  ]);
  expect(shown('mac')).toEqual([
    ['Mac', ['mac/main', 'mac/topic']],
    ['beelink', ['beelink/main']],
  ]);
});

it('labels no computer when a project lives on one or the filter narrows to one', () => {
  const narrowed = navigatorGroupComputers(
    [
      { key: 'beelink/p', environmentId: 'beelink' },
      { key: 'mac/p', environmentId: 'mac' },
    ],
    { ...emptyNavigatorFilter, environments: ['mac'] },
  );
  expect(narrowed).toEqual(['mac']);
  expect(navigatorComputerSections([row('mac/main', 'mac')], narrowed)).toEqual(
    [{ label: undefined, rows: [row('mac/main', 'mac')] }],
  );
});

const subtitle = (
  overrides: Partial<Parameters<typeof navigatorRowSubtitle>[0]>,
) =>
  navigatorRowSubtitle({
    pullRequest: { state: 'none' },
    changes: { state: 'available', count: 0 },
    ...overrides,
  })
    .map(({ text }) => text)
    .join(' · ');

it.each([
  [{}, ''],
  [{ changes: { state: 'available', count: 3 } }, '3 uncommitted'],
  [{ changes: { state: 'unavailable' } }, ''],
  [
    {
      changes: { state: 'available', count: 12 },
      pullRequest: { state: 'available', number: 1252, merged: true },
    },
    '12 uncommitted · #1252 merged',
  ],
  [
    {
      displayTitle: 'Find notes by title',
      changes: { state: 'available', count: 1 },
    },
    'Find notes by title · 1 uncommitted',
  ],
  [
    {
      changes: { state: 'available', count: 4 },
      pullRequest: {
        state: 'available',
        number: 1248,
        merged: false,
        checks: { state: 'available', result: 'failed' },
      },
    },
    '#1248 failing · 4 uncommitted',
  ],
  [
    {
      pullRequest: {
        state: 'available',
        number: 1250,
        merged: false,
        checks: { state: 'available', result: 'passed' },
      },
    },
    '#1250',
  ],
] as const)(
  'says only what is present on the second line: %j',
  (entry, text) => {
    expect(subtitle(entry)).toBe(text);
  },
);

it('reports each offline or reconnecting computer once', () => {
  expect(
    navigatorComputerNotices(
      [
        {
          connection: { environmentId: 'mac' },
          environmentName: 'Mac',
          saved: true,
        },
        {
          connection: { environmentId: 'mac' },
          environmentName: 'Mac',
          saved: true,
        },
        {
          connection: { environmentId: 'beelink' },
          environmentName: 'beelink',
          saved: false,
        },
        {
          connection: { environmentId: 'nas' },
          environmentName: 'nas',
          saved: false,
        },
      ],
      'beelink',
    ),
  ).toEqual([
    { environmentId: 'mac', name: 'Mac', state: 'offline' },
    { environmentId: 'beelink', name: 'beelink', state: 'reconnecting' },
  ]);
});

it('keeps a compact project’s title and pull request on its second line and leaves the count to its summary', () => {
  expect(
    navigatorRowSubtitle(
      {
        displayTitle: 'Find notes by title',
        changes: { state: 'available', count: 2 },
        pullRequest: { state: 'available', number: 1250, merged: false },
      },
      { compact: true },
    ).map(({ kind, text }) => [kind, text]),
  ).toEqual([
    ['title', 'Find notes by title'],
    ['pull-request', '#1250'],
  ]);
});

it.each([
  [{ state: 'writing', opened: false, openCalls: 2 }, 'Writing'],
  [{ state: 'ready', opened: false, openCalls: 2 }, 'New'],
  [{ state: 'failed', opened: false, openCalls: 2 }, 'Failed'],
  [{ state: 'failed', opened: true, openCalls: 1 }, '1 call'],
  [{ state: 'ready', opened: true, openCalls: 2 }, '2 calls'],
  [{ state: 'ready', opened: true, openCalls: 0 }, undefined],
] as const)('labels %o as %s', (walkthrough, text) => {
  expect(
    navigatorWalkthroughState({ walkthrough: { runId: 'run', ...walkthrough } })
      ?.text,
  ).toBe(text);
});
