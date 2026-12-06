import { expect, test } from 'vite-plus/test';
import { commitMatches, historySearch, olderCommitSearch } from './search.ts';

const welcome = {
  oid: 'e22435d0c1a7f3b9e8d6c5b4a3f2e1d0c9b8a7f6',
  subject: 'Add a welcome message',
  author: { name: 'Ada Lovelace' },
};
const seed = {
  oid: '321b205b21462d3d19e0e1928afd29ec73a5ab98',
  subject: 'Plant the first seed',
  author: { name: 'Grace Hopper' },
};

test.each([
  ['the subject, ignoring case', 'WELCOME', true],
  ['the author name', 'lovelace', true],
  ['a short id', 'e22435d', true],
  ['a full id', welcome.oid, true],
  ['an id in capitals', 'E22435D', true],
  ['surrounding whitespace', '  welcome message ', true],
  ['an empty query', '   ', true],
  ['hex text inside the id, not at its start', '435d0c1', false],
  ['text it does not contain', 'seed', false],
])('a commit matches %s', (_case, query, matches) => {
  expect(commitMatches(welcome, query)).toBe(matches);
});

test('an empty query keeps every loaded commit and is not a search', () => {
  expect(
    historySearch({ commits: [welcome, seed], end: { kind: 'more' } }, ' '),
  ).toEqual({ searching: false, commits: [welcome, seed], empty: undefined });
});

test('a search keeps only matching commits', () => {
  expect(
    historySearch(
      { commits: [welcome, seed], end: { kind: 'more' } },
      'hopper',
    ),
  ).toEqual({ searching: true, commits: [seed], empty: undefined });
});

test('a search without matches says how far it looked while older commits remain', () => {
  expect(
    historySearch({ commits: [welcome, seed], end: { kind: 'more' } }, 'fix'),
  ).toEqual({
    searching: true,
    commits: [],
    empty: 'No matches in the latest 2 commits.',
  });
});

test('a search without matches at the start of history says nothing matches', () => {
  expect(
    historySearch(
      {
        commits: [welcome, seed],
        end: { kind: 'end', message: 'Start of history.' },
      },
      'fix',
    ).empty,
  ).toBe('No commits match.');
});

test('a search says nothing about matches before any commit is loaded', () => {
  expect(
    historySearch({ commits: [], end: { kind: 'reading' } }, 'fix').empty,
  ).toBeUndefined();
});

test.each([
  [
    'older commits remain',
    { kind: 'more' } as const,
    false,
    { pending: false },
  ],
  [
    'a page is being read',
    { kind: 'reading' } as const,
    false,
    { pending: true },
  ],
  ['a search is running', { kind: 'more' } as const, true, { pending: true }],
  [
    'history has ended',
    { kind: 'end', message: 'Start of history.' } as const,
    false,
    undefined,
  ],
  [
    'older commits failed',
    { kind: 'failed', message: 'Older commits could not be loaded.' } as const,
    false,
    undefined,
  ],
])('searching older commits when %s', (_case, end, running, offer) => {
  expect(olderCommitSearch(end, running)).toEqual(offer);
});
