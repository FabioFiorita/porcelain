import { expect, it } from 'vite-plus/test';
import { folderMoves } from './folder-moves.ts';
import { type FileEdit, piledFiles, reviewPiles } from './review-piles.ts';
import type { BranchChangeItem } from './review.ts';

const item = (
  path: string,
  status: BranchChangeItem['status'] = 'modified',
  oldPath = path,
): BranchChangeItem => ({
  path,
  oldPath,
  newPath: path,
  status,
  oldMode: '100644',
  newMode: '100644',
  fingerprint: path,
  reviewStatus: 'unreviewed',
});

const edit = (path: string, kind: FileEdit['edit'], added = 1): FileEdit => ({
  path,
  added,
  removed: 0,
  edit: kind,
  removedTests: [],
  addedTests: 0,
});

it('puts every file of the branch in exactly one pile, by what happened to it', () => {
  const files = [
    item('src/room.ts', 'renamed', 'src/call.ts'),
    item('src/worker.ts', 'renamed', 'src/run.ts'),
    item('src/uses.ts'),
    item('src/small.ts'),
    item('src/large.ts'),
    item('src/large.spec.ts'),
    item('src/one.ts'),
    item('src/gone.ts', 'deleted'),
    item('src/gone.spec.ts', 'deleted'),
    item('README.md'),
    item('src/unread.ts', 'added'),
  ];
  const piles = reviewPiles(
    piledFiles(files, [
      edit('src/room.ts', 'none', 0),
      edit('src/worker.ts', 'edited'),
      edit('src/uses.ts', 'imports'),
      edit('src/small.ts', 'edited', 2),
      edit('src/large.ts', 'edited', 90),
      edit('src/large.spec.ts', 'edited'),
      edit('src/one.ts', 'repeated'),
      edit('src/gone.ts', 'edited'),
      edit('src/gone.spec.ts', 'edited'),
      edit('README.md', 'edited'),
    ]),
  );
  expect(
    piles.map((pile) => [pile.id, ...pile.files.map((f) => f.path)]),
  ).toEqual([
    ['code', 'src/large.ts', 'src/small.ts', 'src/worker.ts', 'src/unread.ts'],
    ['tests', 'src/large.spec.ts'],
    ['repeated', 'src/one.ts'],
    ['imports', 'src/uses.ts'],
    ['moves', 'src/room.ts'],
    ['removed-tests', 'src/gone.spec.ts'],
    ['removed', 'src/gone.ts'],
    ['support', 'README.md'],
  ]);
});

it('splits a pile that is too large by folder without losing a file', () => {
  const files = ['server', 'web'].flatMap((folder) =>
    Array.from({ length: 20 }, (_, index) =>
      item(`apps/${folder}/file${index}.ts`),
    ),
  );
  const [code] = reviewPiles(piledFiles([...files, item('apps/main.ts')], []));
  expect(
    code?.areas.map(({ folder, files: inside }) => [folder, inside.length]),
  ).toEqual([
    ['apps/server', 20],
    ['apps/web', 20],
    ['apps', 1],
  ]);
});

it('draws one line per folder that moved, whatever the depth of its files', () => {
  const { root, groups } = folderMoves([
    { path: 'app/tests/check/a.ts', oldPath: 'app/voice/check/a.ts' },
    { path: 'app/tests/check/deep/b.ts', oldPath: 'app/voice/check/deep/b.ts' },
    { path: 'app/voice/room/c.ts', oldPath: 'app/voice/c.ts' },
    { path: 'app/voice/same.ts', oldPath: 'app/voice/same.ts' },
  ]);
  expect(root).toBe('app');
  expect(
    groups.map(({ from, to }) => [
      from,
      ...to.map(({ folder, files }) => `${folder} ${files.length}`),
    ]),
  ).toEqual([
    ['voice/check', 'tests/check 2'],
    ['voice', 'voice/room 1'],
  ]);
});
