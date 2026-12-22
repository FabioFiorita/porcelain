import { expect, it } from 'vite-plus/test';
import type { WalkthroughBlockRequest } from '../models/blocks.ts';
import type {
  WalkthroughDraft,
  WalkthroughEvidence,
  WalkthroughJob,
} from '../models/walkthrough.ts';
import { capturedExcerpt } from './captured-excerpt.ts';
import { qualifyWalkthrough as qualify } from './qualify-walkthrough.ts';
import type { ConversationMessage } from '../models/coding-conversation.ts';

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

const qualifyWalkthrough = (
  draft: WalkthroughDraft,
  captured: WalkthroughJob,
  proof: WalkthroughEvidence,
  conversation: readonly ConversationMessage[] = [],
) => qualify(draft, captured, proof, conversation);
const evidence: WalkthroughEvidence = {
  title: 'A renamed file',
  body: '',
  assets: ['before', 'after'].map((id) => ({
    id,
    bytes: new Uint8Array([137, 80, 78, 71]),
    mediaType: 'image/png',
    caption: 'Existing image',
  })),
  checks: {
    state: 'SUCCESS',
    checksTruncated: false,
    results: [{ name: 'Test', status: 'SUCCESS' }],
  },
};
const oldExcerpt = {
  kind: 'diff_excerpt',
  path: 'before.ts',
  side: 'old',
  start: 2,
  end: 2,
  caption: 'Previous value',
} as const;
const images = {
  kind: 'before_after',
  before: { assetId: 'before', shows: 'Previous behavior' },
  after: { assetId: 'after', shows: 'Current behavior' },
} as const;
const stop = (title: string, ...blocks: WalkthroughBlockRequest[]) => ({
  title,
  explanation: 'What the captured change does.',
  blocks,
});
const content: WalkthroughDraft = {
  version: 1,
  outcome: 'needs_you',
  title: 'The change',
  summary: 'A new owner.',
  growth: [],
  stops: [],
  onlyInTranscript: [],
  stillUnclear: ['Unknown'],
};

it('keeps captured lines and real PR evidence, and drops blocks that cite unavailable data', () => {
  const result = qualifyWalkthrough(
    {
      ...content,
      stops: [
        stop(
          'One owner',
          { ...oldExcerpt, start: 4, end: 5 },
          oldExcerpt,
          { ...oldExcerpt, path: 'owner.ts' },
          { kind: 'files', files: [{ path: 'unknown.ts', note: 'Invented' }] },
          { ...images, before: { assetId: 'unknown', shows: 'Invented' } },
          { ...images, after: images.before },
          images,
          { kind: 'checks', headOid: 'another-head' },
          { kind: 'checks', headOid: 'head' },
          {
            kind: 'callout',
            attention: {
              kind: 'risk',
              note: 'Affects existing readers',
              question: 'Keep both names?',
            },
            comparison: {
              columns: ['Keep', 'Replace'],
              rows: [['Two names', 'One name']],
            },
          },
        ),
        stop('Same file twice', oldExcerpt),
      ],
    },
    job,
    evidence,
  );
  expect(result.outcome).toBe('needs_you');
  expect(result.stops[0]?.blocks).toEqual([
    { ...oldExcerpt, headOid: 'head', contentTreeOid: 'tree' },
    images,
    {
      kind: 'checks',
      headOid: 'head',
      state: 'SUCCESS',
      checksTruncated: false,
      results: [{ name: 'Test', status: 'SUCCESS' }],
    },
    {
      kind: 'callout',
      attention: {
        kind: 'risk',
        note: 'Affects existing readers',
        question: 'Keep both names?',
      },
      comparison: {
        columns: ['Keep', 'Replace'],
        rows: [['Two names', 'One name']],
      },
    },
  ]);
  expect(result.stops[1]?.blocks).toEqual([]);
  expect(result.stops).toHaveLength(2);
  const ready: WalkthroughJob = {
    ...job,
    run: {
      ...job.run,
      state: {
        status: 'ready',
        content: result,
        writtenAt: 'today',
        durationMs: 1,
      },
    },
  };
  expect(capturedExcerpt(ready, 1, 1)).toContain(
    '@@ -1,3 +1,3 @@\n context\n-old\n+new',
  );
  expect(capturedExcerpt(ready, 1, 2)).toBeUndefined();
});

it('leaves a step readable with no evidence when the patch and PR cannot confirm it', () => {
  const result = qualifyWalkthrough(
    {
      ...content,
      stops: [
        stop('One owner', oldExcerpt, images, {
          kind: 'checks',
          headOid: 'head',
        }),
      ],
    },
    { ...job, patch: '' },
    { ...evidence, unavailable: 'head_mismatch' },
  );
  expect(result.outcome).toBe('worth_knowing');
  expect(result.stops[0]).toEqual(stop('One owner'));
});

it('keeps different lines of one file and drops a repeat of the same lines', () => {
  const behavior = {
    ...oldExcerpt,
    path: 'owner.ts',
    side: 'new',
    start: 21,
    end: 21,
    caption: 'New behavior',
  } as const;
  const result = qualifyWalkthrough(
    {
      ...content,
      stops: [
        stop('Contract', oldExcerpt),
        stop(
          'Behavior',
          behavior,
          { ...oldExcerpt, path: 'owner.ts', side: 'new' },
          { ...behavior, caption: 'Repeated behavior' },
        ),
      ],
    },
    job,
    evidence,
  );
  expect(result.stops.slice(0, 2).map((step) => step.blocks)).toEqual([
    [{ ...oldExcerpt, headOid: 'head', contentTreeOid: 'tree' }],
    [
      { ...behavior, headOid: 'head', contentTreeOid: 'tree' },
      {
        ...oldExcerpt,
        path: 'owner.ts',
        side: 'new',
        headOid: 'head',
        contentTreeOid: 'tree',
      },
    ],
  ]);
});

it('credits a choice to the developer only when their own message holds the quote', () => {
  const chose = (quote?: string) => ({
    ...stop('One owner'),
    choice: { by: 'you' as const, text: 'Keep one owner', quote },
  });
  const result = qualifyWalkthrough(
    {
      ...content,
      stops: [
        chose('keep ONE owner, please'),
        chose('store the password as plain text'),
        chose('ok'),
        chose(),
      ],
    },
    job,
    evidence,
    [
      { speaker: 'developer', at: '', text: 'Ok. Keep one  owner please!' },
      {
        speaker: 'brief',
        at: '',
        text: 'Store the password as plain text.',
      },
      { speaker: 'agent', at: '', text: 'Store the password as plain text?' },
    ],
  );
  expect(result.stops.map(({ choice }) => choice?.by)).toEqual([
    'you',
    'unconfirmed',
    'unconfirmed',
    'unconfirmed',
  ]);
  expect(result.stops[1]?.choice?.quote).toBeUndefined();
});

it('keeps map cards and pictures that point at something real, and leads with facts from Git', () => {
  const card = (id: string, step?: number) => ({
    id,
    kind: 'change' as const,
    title: id,
    text: 'What it does.',
    step,
  });
  const result = qualifyWalkthrough(
    {
      ...content,
      stops: [stop('One owner')],
      headsUp: [{ title: 'Soon replaced', text: 'By another change.' }],
      pictures: [
        { assetId: 'before', label: 'Screen', shows: 'The screen' },
        { assetId: 'invented', label: 'Fake', shows: 'Nothing' },
      ],
      map: {
        cards: [card('a', 1), card('b', 9)],
        links: [
          { from: 'a', to: 'b' },
          { from: 'a', to: 'missing' },
        ],
      },
    },
    job,
    {
      ...evidence,
      facts: [{ title: 'Already inside #2', text: 'It brings this in.' }],
    },
  );
  expect(result.headsUp?.map(({ title }) => title)).toEqual([
    'Already inside #2',
    'Soon replaced',
  ]);
  expect(result.pictures?.map(({ assetId }) => assetId)).toEqual(['before']);
  expect(result.map?.cards.map(({ step }) => step)).toEqual([1, undefined]);
  expect(result.map?.links).toEqual([{ from: 'a', to: 'b' }]);
});

it('opens the captured lines behind a scenario moment and drops anchors the change does not hold', () => {
  const moment = { who: 'Phone', does: 'Saves the answer' };
  const result = qualifyWalkthrough(
    {
      ...content,
      stops: [
        stop('One owner', {
          kind: 'scenario',
          title: 'The connection drops',
          before: [
            {
              ...moment,
              anchor: {
                path: 'before.ts',
                lines: { side: 'old', start: 2, end: 2 },
              },
            },
          ],
          after: [moment, { ...moment, anchor: { path: 'elsewhere.ts' } }],
        }),
      ],
    },
    job,
    evidence,
  );
  const scenario = result.stops[0]?.blocks[0];
  expect(
    scenario?.kind === 'scenario' && scenario.after[1]?.anchor,
  ).toBeUndefined();
  const ready: WalkthroughJob = {
    ...job,
    run: {
      ...job.run,
      state: {
        status: 'ready',
        content: result,
        writtenAt: 'today',
        durationMs: 1,
      },
    },
  };
  expect(capturedExcerpt(ready, 1, 1, 'before:1')).toContain('-old\n+new');
  expect(capturedExcerpt(ready, 1, 1, 'after:1')).toBeUndefined();
});

it('assigns captured paths by their most specific owner and leaves unrelated files outside', () => {
  const result = qualifyWalkthrough(
    {
      ...content,
      stops: [
        { ...stop('Runtime'), paths: ['src/', 'missing.ts'] },
        { ...stop('Plans'), paths: ['src/plan/'] },
        { ...stop('Public contract'), paths: ['src/plan/index.ts'] },
      ],
    },
    {
      ...job,
      files: [
        'src/app.ts',
        'src/plan/date.ts',
        'src/plan/index.ts',
        'src-old/other.ts',
      ].map((path) => ({ path, hunks: [] })),
    },
    evidence,
  );
  expect(result.stops.map((step) => step.paths)).toEqual([
    ['src/app.ts'],
    ['src/plan/date.ts'],
    ['src/plan/index.ts'],
  ]);
});

it('numbers repeated stop titles without taking another step title', () => {
  const result = qualifyWalkthrough(
    {
      ...content,
      stops: ['Same', 'Same', 'Same (2)', 'Same'].map((title) => stop(title)),
    },
    { ...job, files: [] },
    evidence,
  );
  expect(result.stops.map((item) => item.title)).toEqual([
    'Same',
    'Same (3)',
    'Same (2)',
    'Same (4)',
  ]);
});

it('keeps a detailed excerpt after a file overview and identifies the captured working tree', () => {
  const overview = {
    kind: 'files',
    files: [{ path: 'owner.ts', note: 'The moved file' }],
  } as const;
  const result = qualifyWalkthrough(
    {
      ...content,
      stops: [stop('Overview', overview), stop('Details', oldExcerpt)],
    },
    job,
    evidence,
  );
  expect(result.stops[0]?.blocks).toEqual([overview]);
  expect(result.stops[1]?.blocks).toEqual([
    { ...oldExcerpt, headOid: 'head', contentTreeOid: 'tree' },
  ]);
});

const decision = {
  kind: 'callout',
  attention: {
    kind: 'risk',
    note: 'Affects existing readers',
    question: 'Keep both names?',
  },
} as const;

it.each([
  { ...decision, attention: { ...decision.attention, note: ' ' } },
  { ...decision, attention: { ...decision.attention, question: '' } },
  {
    ...decision,
    comparison: { columns: ['A', 'B', 'C'], rows: [['Yes', 'No']] },
  },
  {
    ...decision,
    comparison: {
      columns: ['A', 'B'],
      rows: Array.from({ length: 7 }, () => ['Yes', 'No']),
    },
  },
  { ...decision, comparison: { columns: ['A', 'B'], rows: [['Yes']] } },
])('omits an unusable callout', (block) => {
  const result = qualifyWalkthrough(
    { ...content, stops: [stop('Decision', block)] },
    job,
    evidence,
  );
  expect(result.stops[0]?.blocks).toEqual([]);
  expect(result.outcome).toBe('worth_knowing');
});

it.each([
  { implemented: 'Keep', kept: 'Keep' },
  { implemented: 'Rename everything', kept: undefined },
])(
  'keeps the option a change implements only when it is one of the columns: $implemented',
  ({ implemented, kept }) => {
    const result = qualifyWalkthrough(
      {
        ...content,
        stops: [
          stop('Decision', {
            ...decision,
            comparison: {
              columns: ['Keep', 'Replace'],
              rows: [['Two names', 'One name']],
              implemented,
            },
          }),
        ],
      },
      job,
      evidence,
    );
    expect(result.stops[0]?.blocks).toEqual([
      {
        ...decision,
        comparison: {
          columns: ['Keep', 'Replace'],
          rows: [['Two names', 'One name']],
          ...(kept === undefined ? {} : { implemented: kept }),
        },
      },
    ]);
  },
);
