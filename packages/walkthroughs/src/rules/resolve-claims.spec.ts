import { expect, it } from 'vite-plus/test';
import type { ClaimedFile } from '../models/overview.ts';
import { resolveClaims } from './resolve-claims.ts';

const file = (path: string, more: Partial<ClaimedFile> = {}): ClaimedFile => ({
  path,
  oldPath: path,
  status: 'modified',
  sameContent: false,
  patch: '--- a\n+++ b\n@@ -1 +1 @@\n-was\n+is',
  ...more,
});
const claimOf = (files: readonly string[], changed: readonly ClaimedFile[]) =>
  resolveClaims(
    [{ id: 'one', title: 'One', parts: [{ title: 'Part', files }] }],
    changed,
    { new: new Map(), old: new Map() },
  );

it.each([
  ['src', ['src/a.ts', 'src/call/end.ts']],
  ['src/*.ts', ['src/a.ts']],
  ['src/**', ['src/a.ts', 'src/call/end.ts']],
  ['**/end.ts', ['src/call/end.ts', 'end.ts']],
  ['src/**/*.ts', ['src/a.ts', 'src/call/end.ts']],
  [`${'**/*'.repeat(40)}z`, []],
])('takes only the files %s names', (pattern, taken) => {
  const files = [
    'src/a.ts',
    'src/call/end.ts',
    'srcs/b.md',
    'end.ts',
    'bend.ts',
  ];

  expect(
    claimOf(
      [pattern],
      files.map((path) => file(path)),
    ).claims[0]?.parts[0]?.files,
  ).toEqual(taken);
});

it('says which files have no line count instead of counting them as nothing', () => {
  const { claims } = claimOf(
    ['src'],
    [
      file('src/a.ts'),
      file('src/huge.json', { patch: undefined }),
      file('src/moved.png', {
        status: 'renamed',
        sameContent: true,
        patch: undefined,
      }),
    ],
  );

  expect(claims[0]?.facts).toEqual({
    added: 0,
    deleted: 0,
    moved: 1,
    edited: 2,
    linesAdded: 1,
    linesRemoved: 1,
    uncounted: 1,
  });
});
