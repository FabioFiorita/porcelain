import { expect, it } from 'vite-plus/test';
import type { BranchChangeItem } from '@porcelain/client/changes/rules';
import type { ReviewClaim } from '@porcelain/client/walkthroughs/rules';
import { countedClaims, mergeParts, placeText } from './merge-review';

const item = (path: string, reviewed = false): BranchChangeItem => ({
  path,
  oldPath: path,
  newPath: path,
  status: 'modified',
  oldMode: '100644',
  newMode: '100644',
  fingerprint: path,
  reviewStatus: reviewed ? 'reviewed' : 'unreviewed',
});

const claim: ReviewClaim = {
  id: 'voice',
  title: 'The voice moved',
  ships: true,
  facts: {
    added: 0,
    deleted: 0,
    moved: 0,
    edited: 2,
    linesAdded: 0,
    linesRemoved: 0,
  },
  parts: [
    { title: 'room', files: ['room.ts', 'gone.ts'], lines: [] },
    { title: 'memory', files: ['memory.ts'], lines: [] },
  ],
  compare: [],
  watch: [],
};

it('counts each file of the branch once, also those no claim explains', () => {
  const claims = countedClaims(
    [claim],
    [item('room.ts', true), item('memory.ts'), item('late.ts')],
  );

  expect(
    claims.map((entry) =>
      mergeParts(entry).map(({ name, items, left }) => [
        name,
        items.map(({ path }) => path),
        left,
      ]),
    ),
  ).toEqual([
    [
      ['room', ['room.ts'], 0],
      ['memory', ['memory.ts'], 1],
    ],
    [['The files', ['late.ts'], 1]],
  ]);
});

it('quotes the changed line of a place, not the lines around it', () => {
  const patch = '--- a/room.ts\n+++ b/room.ts\n@@ -1,2 +1,2 @@\n at\n-was\n+is';
  const place = { path: 'room.ts', start: 2, end: 2, patch };

  expect(placeText({ ...place, side: 'old' })).toBe('was');
  expect(placeText({ ...place, side: 'new' })).toBe('is');
});
