import { expect, it } from 'vite-plus/test';
import {
  worktreePullRequest,
  editPullRequestCommentDraft,
  mergeConfirmation,
  pullRequestBase,
  pullRequestCheckout,
  pullRequestWorktreeChoices,
  callNotesAtHead,
  githubUnavailable,
  pullRequestChecks,
  pullRequestCommentBlock,
  pullRequestConversation,
  type PullRequestRead,
  pullRequestMergeBlock,
  pullRequestMergeMethods,
  pullRequestNumber,
  pullRequestRepository,
  pullRequestRollup,
  pullRequestState,
  pullRequestStateLabel,
  resolvedCommentsLabel,
  pullReviewState,
} from './pull-request.ts';

const passed = { name: 'static', status: 'COMPLETED', conclusion: 'SUCCESS' };
const skipped = { name: 'docs', status: 'COMPLETED', conclusion: 'SKIPPED' };
const running = { name: 'e2e', status: 'IN_PROGRESS' };
const pending = { name: 'ci/legacy', status: 'PENDING' };
const failed = { name: 'units', status: 'COMPLETED', conclusion: 'FAILURE' };
const errored = { name: 'ci/legacy', status: 'COMPLETED', conclusion: 'ERROR' };

it('keeps a conversation draft tied to its repository across a refresh', () => {
  const original = editPullRequestCommentDraft(
    undefined,
    { owner: 'fixture', repo: 'project' },
    'A draft',
  );
  expect(
    pullRequestCommentBlock(original, { owner: 'fixture', repo: 'project' }),
  ).toBeUndefined();
  expect(
    pullRequestCommentBlock(original, {
      owner: 'fixture',
      repo: 'replacement',
    }),
  ).toBe(
    'This draft belongs to a different repository. Copy or clear it before commenting here.',
  );
  expect(
    editPullRequestCommentDraft(
      original,
      { owner: 'fixture', repo: 'replacement' },
      'An edit',
    ),
  ).toEqual({
    repository: { owner: 'fixture', repo: 'project' },
    body: 'An edit',
  });
  const cleared = editPullRequestCommentDraft(
    original,
    { owner: 'fixture', repo: 'replacement' },
    '',
  );
  expect(
    editPullRequestCommentDraft(
      cleared,
      { owner: 'fixture', repo: 'replacement' },
      'New draft',
    ),
  ).toEqual({
    repository: { owner: 'fixture', repo: 'replacement' },
    body: 'New draft',
  });
});

it.each([
  [[], false, { tone: 'none', label: 'No checks', short: 'No checks' }],
  [
    Array.from({ length: 12 }, () => passed),
    false,
    { tone: 'passed', label: '12 checks passed', short: '12 checks' },
  ],
  [
    [passed],
    false,
    { tone: 'passed', label: '1 check passed', short: '1 check' },
  ],
  [
    [passed, skipped],
    false,
    { tone: 'passed', label: '1 check passed, 1 skipped', short: '1 check' },
  ],
  [
    [skipped],
    false,
    { tone: 'none', label: '1 check skipped', short: '1 skipped' },
  ],
  [
    [passed, skipped],
    true,
    {
      tone: 'none',
      label: '2+ checks listed, result incomplete',
      short: 'Checks incomplete',
    },
  ],
  [
    [
      ...Array.from({ length: 8 }, () => passed),
      running,
      pending,
      running,
      running,
    ],
    false,
    { tone: 'running', label: '4 of 12 checks running', short: '4 running' },
  ],
  [
    [passed, running, failed, errored],
    false,
    { tone: 'failed', label: '2 of 4 checks failed', short: '2 failed' },
  ],
])('summarises %j as GitHub checks', (checks, truncated, expected) => {
  expect(pullRequestChecks(checks, truncated)).toEqual(expected);
});

it.each([
  ['SUCCESS', { tone: 'passed', label: 'Checks passing' }],
  ['PENDING', { tone: 'running', label: 'Checks running' }],
  ['EXPECTED', { tone: 'running', label: 'Checks running' }],
  ['FAILURE', { tone: 'failed', label: 'Checks failing' }],
  ['ERROR', { tone: 'failed', label: 'Checks failing' }],
  [undefined, { tone: 'none', label: 'No checks' }],
])('names the rollup %s without GitHub’s raw value', (summary, expected) => {
  expect(pullRequestRollup(summary)).toEqual(expected);
});

it.each([
  ['no-access', 'settings', 'Choose an account'],
  ['gh-not-installed', 'install', 'How to install'],
  ['no-accounts', 'copy', 'Copy gh auth login'],
  ['rate-limited', 'retry', 'Try again'],
] as const)('offers the way out of %s', (reason, kind, label) => {
  expect(githubUnavailable(reason).action).toMatchObject({ kind, label });
});

it.each([
  ['APPROVED', 'Approved'],
  ['COMMENTED', undefined],
])('labels the GitHub review state %s', (state, label) => {
  expect(pullReviewState(state)?.label).toBe(label);
});

it('reads the number and repository from a pull request link', () => {
  const url = 'https://github.com/FabioFiorita/porcelain/pull/482';
  expect(pullRequestNumber(url)).toBe(482);
  expect(pullRequestRepository(url)).toBe('FabioFiorita/porcelain');
  expect(pullRequestNumber('https://github.com/a/b')).toBeUndefined();
});

it.each([
  'FAILURE',
  'ERROR',
  'CANCELLED',
  'TIMED_OUT',
  'ACTION_REQUIRED',
  'STARTUP_FAILURE',
  'STALE',
])('never calls %s checks passed', (conclusion) => {
  expect(
    pullRequestChecks([{ name: 'ci', status: 'COMPLETED', conclusion }], false),
  ).toEqual({
    tone: 'failed',
    label: '1 of 1 check failed',
    short: '1 failed',
  });
});

it.each(['QUEUED', 'REQUESTED', 'WAITING', 'PENDING', 'IN_PROGRESS'])(
  'keeps %s checks running',
  (status) => {
    expect(pullRequestChecks([{ name: 'ci', status }], false)).toEqual({
      tone: 'running',
      label: '1 of 1 check running',
      short: '1 running',
    });
  },
);

it.each([
  [
    'SUCCESS',
    { tone: 'passed', label: 'Checks passing', short: 'Checks passing' },
  ],
  [
    undefined,
    {
      tone: 'none',
      label: '1+ checks listed, result incomplete',
      short: 'Checks incomplete',
    },
  ],
] as const)(
  'uses the authoritative %s rollup for a partial check list',
  (summary, expected) => {
    expect(pullRequestChecks([passed], true, summary)).toEqual(expected);
  },
);

it('counts a required status that has not reported as running', () => {
  expect(
    pullRequestChecks([{ ...passed, conclusion: 'EXPECTED' }], false),
  ).toMatchObject({ tone: 'running' });
});

it.each([
  ['open', false, 'open', 'Open'],
  ['open', true, 'draft', 'Draft'],
  ['closed', true, 'closed', 'Closed'],
  ['merged', true, 'merged', 'Merged'],
] as const)(
  'shows a %s PR with draft %s as %s, labelled %s',
  (state, draft, shown, label) => {
    expect(pullRequestState({ state, draft })).toBe(shown);
    expect(pullRequestStateLabel({ state, draft })).toBe(label);
  },
);

it('nests inline comments under their review while retaining orphan and older-server comments', () => {
  type TimelineItem = Extract<
    PullRequestRead,
    { kind: 'available' }
  >['pullRequest']['timeline'][number];
  const item = (
    id: string,
    kind: TimelineItem['kind'],
    reviewId?: string,
  ): TimelineItem => ({
    id,
    kind,
    reviewId,
    author: undefined,
    time: '2026-10-19T12:00:00Z',
    body: id,
    url: 'https://github.com/comment',
  });
  const entries = [
    item('inline', 'review-comment', 'review'),
    item('orphan', 'review-comment', 'missing'),
    item('legacy', 'review-comment'),
    item('issue', 'comment'),
    item('review', 'review'),
  ];
  expect(
    pullRequestConversation(entries).map(({ item, comments }) => ({
      id: item.id,
      comments: comments.map((comment) => comment.id),
    })),
  ).toEqual([
    { id: 'orphan', comments: [] },
    { id: 'legacy', comments: [] },
    { id: 'issue', comments: [] },
    { id: 'review', comments: ['inline'] },
  ]);
  expect(
    pullRequestConversation([
      item('review', 'review'),
      { ...item('settled', 'review-comment', 'review'), resolved: true },
      { ...item('open', 'review-comment', 'review'), resolved: false },
    ]).map(({ comments, resolved }) => [
      comments.map(({ id }) => id),
      resolved.map(({ id }) => id),
    ]),
  ).toEqual([[['open'], ['settled']]]);
  expect(pullRequestConversation([])).toEqual([]);
});

it('says where resolved comments are', () => {
  const at = (path?: string, line?: number) => ({
    id: `${path}:${line}`,
    kind: 'review-comment' as const,
    author: undefined,
    time: '2026-10-19T12:00:00Z',
    body: 'Settled',
    url: 'https://github.com/comment',
    path,
    line,
  });
  expect(
    [
      [at('src/total.ts', 12)],
      [at('src/total.ts', 12), at('src/total.ts', 40)],
      [at('src/total.ts', 12), at('src/price.ts', 3), at('src/item.ts', 1)],
      [at()],
    ].map(resolvedCommentsLabel),
  ).toEqual([
    '1 resolved comment on total.ts, line 12',
    '2 resolved comments on total.ts',
    '3 resolved comments on total.ts and 2 other files',
    '1 resolved comment',
  ]);
});

const mergeablePull = {
  state: 'open',
  draft: false,
  mergeable: 'MERGEABLE',
  checks: [passed],
  checksTruncated: false,
  checksSummary: 'SUCCESS',
  baseBranch: 'main',
  headSha: '653d8396c7c1b6a503c3096d3f46a0f45cf33ca8',
} as const;

it.each([
  [{}, undefined],
  [{ state: 'closed' }, 'This pull request is closed.'],
  [{ draft: true }, 'It is a draft. Mark it ready for review on GitHub.'],
  [{ mergeMethods: [] }, 'This repository allows no merge method.'],
  [{ mergeable: 'CONFLICTING' }, 'It conflicts with main.'],
  [{ mergeable: 'UNKNOWN' }, undefined],
  [{ checks: [passed, failed] }, '1 of 2 checks failed.'],
  [{ checks: [passed, running, pending] }, '2 of 3 checks running.'],
  [
    { checks: [passed], checksTruncated: true, checksSummary: 'PENDING' },
    'Checks are still running.',
  ],
] as const)('explains why %o cannot merge', (change, reason) => {
  expect(pullRequestMergeBlock({ ...mergeablePull, ...change })).toBe(reason);
});

it('blocks an undecided call only for the head that would merge', () => {
  expect(
    pullRequestMergeBlock(mergeablePull, {
      headOid: mergeablePull.headSha,
      undecidedCallStep: undefined,
    }),
  ).toBeUndefined();
  expect(
    pullRequestMergeBlock(mergeablePull, {
      headOid: 'ba370399bd1b3ac1a2c5a1d0f00df00df00df00d',
      undecidedCallStep: 2,
    }),
  ).toBeUndefined();
  expect(
    pullRequestMergeBlock(mergeablePull, {
      headOid: mergeablePull.headSha,
      undecidedCallStep: 2,
    }),
  ).toBe('Your call in step 2 is not decided yet.');
  expect(
    pullRequestMergeBlock(mergeablePull, {
      headOid: mergeablePull.headSha,
      undecidedCallStep: 'reading',
    }),
  ).toBe('Reading your decisions on the calls.');
  expect(
    pullRequestMergeBlock(mergeablePull, {
      headOid: mergeablePull.headSha,
      undecidedCallStep: 'unreadable',
    }),
  ).toBe('Your decisions on the calls could not be read.');
  expect(
    pullRequestMergeBlock(
      { ...mergeablePull, checks: [failed] },
      { headOid: mergeablePull.headSha, undecidedCallStep: 2 },
    ),
  ).toBe('1 of 1 check failed.');
});

it('offers the merge methods the repository allows, or all three when unknown', () => {
  expect(
    pullRequestMergeMethods({ mergeMethods: ['squash'] }).map(
      ({ label }) => label,
    ),
  ).toEqual(['Squash and merge']);
  expect(pullRequestMergeMethods({}).map(({ method }) => method)).toEqual([
    'merge',
    'squash',
    'rebase',
  ]);
});

it('finds the checkout of a pull request by its head branch', () => {
  const projects = [
    {
      id: 'p',
      available: true,
      worktrees: [
        { id: 'main', available: true, branch: 'main' },
        { id: 'gone', available: false, branch: 'feature' },
        { id: 'w', available: true, branch: 'feature' },
      ],
    },
  ];
  expect(pullRequestCheckout(projects, 'p', { headBranch: 'feature' })).toEqual(
    {
      projectId: 'p',
      worktreeId: 'w',
    },
  );
  expect(
    pullRequestCheckout(projects, 'p', { headBranch: 'other' }),
  ).toBeUndefined();
  expect(
    pullRequestCheckout(projects, 'q', { headBranch: 'feature' }),
  ).toBeUndefined();
});

it('notes an undecided call and a call needing a commit only at the pull request head', () => {
  const review = {
    headOid: 'abc',
    undecidedCallStep: 2,
    callsNeedingCommit: [1, 3],
  };
  expect(callNotesAtHead(review, 'abc')).toEqual([
    { step: 2, state: 'is not decided yet' },
    { step: 1, state: 'needs a new commit' },
  ]);
  expect(callNotesAtHead(review, 'def')).toEqual([]);
  expect(callNotesAtHead(undefined, 'abc')).toEqual([]);
  expect(
    callNotesAtHead({ headOid: 'abc', undecidedCallStep: 'reading' }, 'abc'),
  ).toEqual([]);
});

it('names the pinned head in the merge confirmation', () => {
  expect(
    mergeConfirmation({
      number: 57,
      headBranch: 'feature/search',
      baseBranch: 'main',
      headSha: '46b9389f'.padEnd(40, '0'),
    }),
  ).toEqual({
    title: 'Merge pull request #57?',
    description:
      'feature/search at 46b9389 goes into main on GitHub. A merge cannot be undone.',
  });
});

it('shows a merged pull request on its worktree but only an open one on the default checkout', () => {
  const merged = { number: 1093, headBranch: 'main', state: 'merged' };
  const open = { number: 1101, headBranch: 'main', state: 'open' };
  expect(
    worktreePullRequest([merged], { branch: 'main', main: false }),
  ).toEqual(merged);
  expect(
    worktreePullRequest([merged], { branch: 'main', main: true }),
  ).toBeUndefined();
  expect(
    worktreePullRequest([merged, open], { branch: 'main', main: true }),
  ).toEqual(open);
});

it('never takes a fork branch of the same name for the branch here', () => {
  const fork = {
    number: 9,
    headBranch: 'main',
    baseBranch: 'release',
    state: 'open',
    crossRepository: true,
  };
  const own = {
    ...fork,
    number: 7,
    baseBranch: 'next',
    crossRepository: false,
  };
  expect(worktreePullRequest([fork, own], { branch: 'main', main: true })).toBe(
    own,
  );
  expect(pullRequestBase([fork, own], 'main')).toBe('refs/remotes/origin/next');
  const worktrees = [{ id: 'main', available: true, branch: 'main' }];
  const projects = [{ id: 'p', available: true, worktrees }];
  expect(pullRequestCheckout(projects, 'p', fork)).toBeUndefined();
});

it('lists open pull requests with their checkout, fork state and what stands out', () => {
  const pull = {
    title: 'Catalog',
    baseBranch: 'feat/spanish',
    author: 'fabio',
  };
  expect(
    pullRequestWorktreeChoices(
      [
        {
          ...pull,
          draft: false,
          number: 1,
          state: 'open',
          headBranch: 'feat/catalog',
        },
        {
          ...pull,
          draft: false,
          number: 2,
          state: 'merged',
          headBranch: 'feat/old',
        },
        {
          ...pull,
          draft: true,
          mergeable: 'CONFLICTING',
          checksSummary: 'FAILURE',
          number: 3,
          state: 'open',
          headBranch: 'feat/checked',
        },
        {
          ...pull,
          draft: false,
          mergeable: 'UNKNOWN',
          checksSummary: 'PENDING',
          number: 4,
          state: 'open',
          headBranch: 'main',
          crossRepository: true,
        },
      ],
      [
        { id: 'tree-main', available: true, branch: 'main' },
        { id: 'tree-checked', available: true, branch: 'feat/checked' },
      ],
    ),
  ).toEqual([
    {
      ...pull,
      number: 1,
      headBranch: 'feat/catalog',
      worktreeId: undefined,
      fork: false,
      notes: [],
    },
    {
      ...pull,
      number: 3,
      headBranch: 'feat/checked',
      worktreeId: 'tree-checked',
      fork: false,
      notes: [
        { kind: 'draft', text: 'Draft' },
        { kind: 'failed', text: 'Checks failed' },
        { kind: 'conflicts', text: 'Conflicts' },
      ],
    },
    {
      ...pull,
      number: 4,
      headBranch: 'main',
      worktreeId: 'tree-main',
      fork: true,
      notes: [],
    },
  ]);
});
