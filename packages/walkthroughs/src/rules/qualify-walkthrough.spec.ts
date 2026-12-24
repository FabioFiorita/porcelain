import { expect, it } from 'vite-plus/test';
import type { WalkthroughDraft } from '../models/guide.ts';
import type {
  WalkthroughEvidence,
  WalkthroughJob,
} from '../models/walkthrough.ts';
import { qualifyWalkthrough } from './qualify-walkthrough.ts';

const job: WalkthroughJob = {
  worktreePath: '/repo',
  patch: [
    'diff --git a/before.ts b/owner.ts',
    'similarity index 75%',
    'rename from before.ts',
    'rename to owner.ts',
    '--- a/before.ts',
    '+++ b/owner.ts',
    '@@ -1,3 +1,3 @@',
    ' context',
    '-old',
    '+new',
    ' tail',
    '@@ -20,3 +20,3 @@',
    ' context',
    '-old behavior',
    '+new behavior',
    ' tail',
    '',
  ].join('\n'),
  files: [
    {
      path: 'owner.ts',
      oldPath: 'before.ts',
      hunks: [
        { oldStart: 1, oldEnd: 3, newStart: 1, newEnd: 3 },
        { oldStart: 20, oldEnd: 22, newStart: 20, newEnd: 22 },
      ],
    },
    { path: 'support.ts', hunks: [] },
  ],
  run: {
    id: 'fixture',
    projectId: 'project',
    worktreeId: 'tree',
    baseOid: 'base',
    baseRef: 'main',
    headOid: 'head',
    contentTreeOid: 'tree',
    includesUncommitted: true,
    writer: { provider: 'codex', model: 'model', effort: 'medium' },
    createdAt: 'today',
    state: { status: 'running' },
  },
};

const evidence: WalkthroughEvidence = {
  title: 'A renamed file',
  body: '',
  assets: [
    {
      id: 'after',
      bytes: new Uint8Array([137, 80, 78, 71]),
      mediaType: 'image/png',
      caption: 'Existing image',
    },
  ],
  checks: undefined,
};
type Stop = WalkthroughDraft['stops'][number];
type Excerpt = Stop['excerpts'][number];
const excerpt = (over: Partial<Excerpt>): Excerpt => ({
  path: 'owner.ts',
  side: 'new',
  start: 1,
  end: 3,
  caption: '',
  notes: [],
  ...over,
});
const noDecision = { question: '', options: [] };
const noAttention = { kind: 'risk', note: '', decision: noDecision } as const;
const stop = (over: Partial<Stop>): Stop => ({
  title: 'A step',
  summary: '',
  attention: noAttention,
  pictures: [],
  excerpts: [],
  files: [],
  ...over,
});
const qualify = (stops: Stop[], captured = job) =>
  qualifyWalkthrough(
    { title: 'The change', summary: '', stops },
    captured,
    evidence,
  ).stops;

it('quotes only lines the captured change holds, and never the same lines twice', () => {
  const [first, second] = qualify([
    stop({
      excerpts: [
        excerpt({
          start: 2,
          end: 2,
          notes: [
            { line: 2, title: 'Real', body: 'On a shown line.' },
            { line: 21, title: 'Elsewhere', body: 'On a line not shown.' },
          ],
        }),
        excerpt({ path: 'invented.ts' }),
        excerpt({ start: 90, end: 95 }),
        excerpt({ path: 'before.ts', side: 'old', start: 21, end: 21 }),
      ],
    }),
    stop({ excerpts: [excerpt({ start: 2, end: 2 })] }),
  ]);
  expect(first?.excerpts).toMatchObject([
    { path: 'owner.ts', start: 2, end: 2, notes: [{ title: 'Real' }] },
    { path: 'before.ts', start: 21, end: 21 },
  ]);
  expect(first?.excerpts[0]?.patch).toContain('@@ -2,1 +2,1 @@\n-old\n+new\n');
  expect(second?.excerpts).toEqual([]);
});

it('names each changed file in one step, and none the change does not have', () => {
  const files = ['src/a.ts', 'src/b.ts', 'docs/c.md'].map((path) => ({
    path,
    hunks: [],
  }));
  const [first, second] = qualify(
    [
      stop({
        excerpts: [excerpt({ start: 2, end: 2 })],
        files: [{ note: 'Same edit', paths: ['src/', 'invented.ts'] }],
      }),
      stop({
        files: [{ note: 'Named', paths: ['src/b.ts', 'src/a.ts', 'owner.ts'] }],
      }),
    ],
    { ...job, files: [...job.files, ...files] },
  );
  expect(first?.files).toEqual([]);
  expect(second?.files).toEqual([
    { note: 'Named', paths: ['src/b.ts', 'src/a.ts'] },
  ]);
});

it('shows only pictures the pull request has, and asks only between real alternatives', () => {
  const option = (label: string) => ({
    label,
    effect: '',
    implemented: false,
  });
  const attention = { kind: 'risk', note: 'Affects readers.' } as const;
  const [first, second] = qualify([
    stop({
      pictures: [
        { assetId: 'after', label: 'After', shows: 'The new page' },
        { assetId: 'invented', label: 'Before', shows: 'Nothing' },
      ],
      attention: {
        ...attention,
        decision: { question: 'Keep it?', options: [option('Yes')] },
      },
    }),
    stop({ attention: { ...attention, decision: noDecision } }),
  ]);
  expect(first?.pictures).toHaveLength(1);
  expect(first?.attention?.decision).toEqual({
    question: 'Keep it?',
    options: [],
  });
  expect(second?.attention).toEqual(attention);
  expect(first?.title).not.toBe(second?.title);
});
