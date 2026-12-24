import { describe, expect, it } from 'vite-plus/test';
import type {
  ListPullRequestsResponse,
  ReadPullRequestResponse,
} from '@porcelain/contracts/projects';
import {
  openPullRequestTotal,
  pullRequestPickerView,
  pullRequestToLookUp,
  typedPullRequestNumber,
} from './pull-request-picker.ts';

const pull = (number: number, state: 'open' | 'merged' = 'open') => ({
  number,
  title: `Pull ${number}`,
  url: `https://github.com/fixture/project/pull/${number}`,
  state,
  draft: false,
  headBranch: `branch-${number}`,
  baseBranch: 'main',
  updatedAt: '2026-12-24T10:00:00Z',
  checksTruncated: false,
});
const list = (openCount: number): ListPullRequestsResponse => ({
  kind: 'available',
  account: 'fixture',
  pullRequests: [pull(12), pull(9), pull(3, 'merged')],
  openCount,
  truncated: false,
  recentlyClosedSince: '2026-12-01T00:00:00Z',
});
const read = <A>(answer: A | undefined, failed = false) => ({
  answer,
  failed,
  waiting: false,
});
const found = (state: 'open' | 'merged'): ReadPullRequestResponse => ({
  kind: 'available',
  account: 'fixture',
  pullRequest: {
    ...pull(7, state),
    repository: { owner: 'fixture', repo: 'project' },
    description: '',
    headSha: 'a'.repeat(40),
    mergeable: 'MERGEABLE',
    labels: [],
    checks: [],
    timeline: [],
    olderConversation: false,
    truncated: false,
  },
});
const numbers = (view: ReturnType<typeof pullRequestPickerView>) =>
  view.pullRequests.map(({ number }) => number);

describe('Finding a pull request in a busy repository', () => {
  it('reads a typed number, and nothing else, as a pull request number', () => {
    expect(
      ['7', ' #7 ', '#', '0', '7a', 'fix 7', '12345678901', ''].map(
        typedPullRequestNumber,
      ),
    ).toEqual([
      7,
      7,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it('asks GitHub for a number only when the list can be missing it', () => {
    expect(pullRequestToLookUp(list(2200), 7)).toBe(7);
    expect(pullRequestToLookUp(undefined, 7)).toBe(7);
    expect(pullRequestToLookUp(list(2200), 12)).toBeUndefined();
    expect(pullRequestToLookUp(list(2200), 3)).toBeUndefined();
    expect(pullRequestToLookUp(list(2), 7)).toBeUndefined();
    expect(
      pullRequestToLookUp({ kind: 'unavailable', reason: 'offline' }, 7),
    ).toBeUndefined();
  });

  it('says how much of the list is shown, and offers the number that was looked up', () => {
    const cut = pullRequestPickerView({
      list: read(list(2200)),
      typed: undefined,
      lookup: undefined,
    });
    expect(cut.status).toBe(
      'Showing 2 of 2,200, the latest updated first. Type a number to find any other.',
    );
    const typed = (lookup: ReturnType<typeof read<ReadPullRequestResponse>>) =>
      pullRequestPickerView({ list: read(list(2200)), typed: 7, lookup });
    expect(typed(read(undefined))).toMatchObject({
      status: 'Looking for #7',
      empty: undefined,
    });
    expect(numbers(typed(read(found('open'))))).toEqual([7, 12, 9]);
    expect(
      numbers(
        pullRequestPickerView({
          list: read(list(2)),
          typed: 9,
          lookup: undefined,
        }),
      ),
    ).toEqual([9, 12]);
    const merged = typed(read(found('merged')));
    expect(numbers(merged)).toEqual([12, 9]);
    expect(merged.status).toBe('#7 is already merged.');
    expect(
      typed(read({ kind: 'unavailable', reason: 'pull-request-not-found' }))
        .status,
    ).toBe('There is no pull request #7.');
  });

  it('finds a number even when the list could not be read', () => {
    const view = pullRequestPickerView({
      list: read(undefined, true),
      typed: 7,
      lookup: read(found('open')),
    });
    expect(numbers(view)).toEqual([7]);
    expect(view.problem).toBe('Pull requests could not be read.');
  });
});

it('counts every open pull request, and keeps the last count while GitHub cannot be read', () => {
  expect(openPullRequestTotal(list(2200), undefined)).toBe(2200);
  expect(openPullRequestTotal(undefined, undefined)).toBe(0);
  expect(
    openPullRequestTotal({ kind: 'unavailable', reason: 'offline' }, 12),
  ).toBe(12);
  expect(
    openPullRequestTotal({ kind: 'unavailable', reason: 'not-github' }, 12),
  ).toBe(0);
});
