import { expect, it } from 'vite-plus/test';
import type { BranchChangeItem } from '@porcelain/client/changes/rules';
import { filesToLookAt, organizedGroups } from './organized-diff';

const item = (path: string): BranchChangeItem => ({
  path,
  oldPath: path,
  newPath: path,
  status: 'modified',
  oldMode: '100644',
  newMode: '100644',
  fingerprint: path,
  reviewStatus: 'unreviewed',
});

it('puts a file that joined the branch later first among those to look at, and drops one that left', () => {
  const groups = organizedGroups(
    {
      base: 'main',
      headOid: 'a',
      groups: [
        { title: 'Fix', why: '', look: true, paths: ['fix.ts', 'gone.ts'] },
        { title: 'Tests', why: '', look: false, paths: ['fix.spec.ts'] },
      ],
    },
    ['fix.ts', 'fix.spec.ts', 'late.ts'].map(item),
  );

  expect(
    groups.map(({ title, items }) => [title, items.map(({ path }) => path)]),
  ).toEqual([
    ['Changed since', ['late.ts']],
    ['Fix', ['fix.ts']],
    ['Tests', ['fix.spec.ts']],
  ]);
  expect(filesToLookAt(groups)).toBe(2);
});
