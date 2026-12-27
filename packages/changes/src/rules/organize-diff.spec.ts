import { expect, it } from 'vite-plus/test';
import type { OrganizableFile } from '../models/diff-organization.ts';
import {
  knownGroups,
  organizedGroups,
  organizeEvidence,
} from './organize-diff.ts';

const file = (
  path: string,
  edit: OrganizableFile['edit'] = 'edited',
  patch = '+code',
): OrganizableFile => ({
  path,
  oldPath: undefined,
  status: 'modified',
  edit,
  content: { kind: 'text', patch },
});

it('never hides a file: what the agent forgets is to look at, and a file in two groups stays with the one to look at', () => {
  const files = [file('fix.ts'), file('fix.spec.ts'), file('forgotten.ts')];

  expect(
    organizedGroups(
      [
        { title: 'Tests', why: 'Follow the fix.', look: false, files: [1, 2] },
        { title: 'The fix', why: 'Waits.', look: true, files: [1, 1, 9] },
      ],
      files,
    ),
  ).toEqual([
    {
      title: 'Not sorted',
      why: 'The agent left these files out, so check them yourself.',
      look: true,
      paths: ['forgotten.ts'],
    },
    { title: 'The fix', why: 'Waits.', look: true, paths: ['fix.ts'] },
    {
      title: 'Tests',
      why: 'Follow the fix.',
      look: false,
      paths: ['fix.spec.ts'],
    },
  ]);
});

it('sorts moves and import edits without the agent, and cuts long patches to fit', () => {
  expect(
    knownGroups([
      file('a.ts', 'none'),
      file('b.ts', 'imports'),
      file('c.ts'),
    ]).map(({ look, paths }) => ({ look, paths })),
  ).toEqual([
    { look: false, paths: ['a.ts'] },
    { look: false, paths: ['b.ts'] },
  ]);
  const evidence = organizeEvidence(
    [file('long.ts', 'edited', 'x'.repeat(5000)), file('short.ts')],
    2000,
  );
  expect(evidence).toContain('(cut, 5000 characters in all)');
  expect(evidence.length).toBeLessThan(2000);
});
