import { describe, expect, it } from 'vite-plus/test';
import type { ReadChangesResponse } from '@porcelain/contracts/changes';
import type {
  WalkthroughContent,
  WalkthroughStop,
} from '@porcelain/contracts/walkthroughs';
import {
  firstDocument,
  walkthroughCodeScopes,
  walkthroughFileCode,
  reviewCodeSections,
  uncoveredPaths,
  richParts,
  stopPaths,
  walkthroughFailureCopy,
  walkthroughPhase,
  walkthroughStartRequest,
  walkthroughStartFailure,
  walkthroughTabTitle,
  type WalkthroughRead,
  type WalkthroughRun,
} from './walkthrough.ts';
import { callState, undecidedCallStep } from './decisions.ts';
import { worktreeOpening } from './opening.ts';
import { readingOf } from '../queries/reading.ts';
import {
  failureCopy,
  readyUpdate,
  initialWriteFailure,
  walkthroughEvidenceNotice,
} from './page.ts';
import {
  acknowledgedWalkthroughPhase,
  walkthroughProgress,
  walkthroughFreshnessText,
} from './progress.ts';
import { AsyncResult } from 'effect/reactivity';

const stop = (
  over: Partial<WalkthroughStop> & { paths?: readonly string[] } = {},
): WalkthroughStop => {
  const { paths = [], ...fields } = over;
  return {
    title: 'A step',
    summary: 'Why it exists.',
    pictures: [],
    excerpts: [],
    files: paths.length > 0 ? [{ note: '', paths }] : [],
    ...fields,
  };
};
const excerpt = (path: string): WalkthroughStop['excerpts'][number] => ({
  path,
  side: 'new',
  start: 1,
  end: 2,
  caption: '',
  notes: [],
  patch: '',
});

const attention = { kind: 'behavior', note: 'It matters.' } as const;

const content = (
  over: Partial<WalkthroughContent> = {},
): WalkthroughContent => ({
  version: 2,
  title: 'A change',
  summary: 'What changed.',
  facts: [],
  stops: [],
  ...over,
});

const run = (state: WalkthroughRun['state']): WalkthroughRun => ({
  id: 'run',
  projectId: 'project',
  worktreeId: 'worktree',
  pullRequestNumber: undefined,
  baseOid: 'a'.repeat(40),
  baseRef: 'refs/heads/main',
  contentTreeOid: 'a'.repeat(40),
  includesUncommitted: false,
  headOid: 'b'.repeat(40),
  writer: { provider: 'claude', model: 'claude-opus-5-5', effort: 'high' },
  sessionId: undefined,
  createdAt: '2026-11-09T00:00:00.000Z',
  state,
});

const read = (
  walkthrough: WalkthroughRun | undefined,
  outOfDate = false,
): WalkthroughRead => ({
  walkthrough,
  freshness: outOfDate ? 'changed' : 'current',
});

describe('stopPaths', () => {
  it('lists each file of a step once, excerpted or merely claimed', () => {
    expect(
      stopPaths(
        stop({
          excerpts: [excerpt('a.ts'), excerpt('a.ts')],
          paths: ['b.ts', 'a.ts'],
        }),
      ),
    ).toEqual(['a.ts', 'b.ts']);
  });
});

describe('stopPaths with the branch renames', () => {
  it('adds the new name of a file the step cites by its old name', () => {
    expect(
      stopPaths(stop({ paths: ['old-name.ts'] }), [
        { path: 'new-name.ts', oldPath: 'old-name.ts' },
        { path: 'other.ts', oldPath: 'elsewhere.ts' },
      ]),
    ).toEqual(['old-name.ts', 'new-name.ts']);
  });
});

describe('walkthroughTabTitle', () => {
  it('names the window after a written walkthrough, else Walkthrough', () => {
    expect(
      walkthroughTabTitle(
        read(
          run({
            status: 'ready',
            content: content({ title: 'Add `notes` to the sample.' }),
            writtenAt: '2026-11-09T00:00:01.000Z',
            durationMs: 1,
            costUsd: undefined,
          }),
        ),
      ),
    ).toBe('Add notes to the sample');
    expect(walkthroughTabTitle(read(undefined))).toBe('Walkthrough');
    expect(walkthroughTabTitle(read(run({ status: 'running' })))).toBe(
      'Walkthrough',
    );
  });
});

describe('walkthroughPhase', () => {
  it('is unwritten when no run exists', () => {
    expect(walkthroughPhase(read(undefined)).kind).toBe('unwritten');
  });

  it('is writing while queued or running', () => {
    expect(walkthroughPhase(read(run({ status: 'queued' }))).kind).toBe(
      'writing',
    );
    expect(walkthroughPhase(read(run({ status: 'running' }))).kind).toBe(
      'writing',
    );
  });

  it('carries the failure and the out-of-date mark', () => {
    expect(
      walkthroughPhase(
        read(
          run({
            status: 'failed',
            failure: { kind: 'timed_out', message: 'Took too long.' },
          }),
        ),
      ),
    ).toMatchObject({ kind: 'failed', failure: { kind: 'timed_out' } });
    expect(
      walkthroughPhase(
        read(
          run({
            status: 'ready',
            content: content(),
            writtenAt: '2026-11-09T00:00:01.000Z',
            durationMs: 1,
            costUsd: undefined,
          }),
          true,
        ),
      ),
    ).toMatchObject({ kind: 'ready', freshness: 'changed' });
  });
});

describe('firstDocument', () => {
  it('shows the walkthrough when the worktree has one', () => {
    expect(firstDocument(read(run({ status: 'running' })))).toBe('walkthrough');
  });

  it('opens Changes when no run exists, independently of Git changes', () => {
    expect(firstDocument(read(undefined))).toBe('changes');
  });
});

describe('walkthroughFailureCopy', () => {
  const claude = {
    provider: 'claude',
    model: 'claude-opus-5-5',
    effort: 'high',
  } as const;
  const codex = { provider: 'codex', model: 'gpt', effort: 'high' } as const;

  it('names the sign-in command of the writer that signed out', () => {
    expect(
      walkthroughFailureCopy(
        { kind: 'signed_out', message: 'ignored' },
        claude,
      ),
    ).toMatchObject({
      title: 'Sign in to Claude again with claude auth login, then try again.',
      command: 'claude auth login',
    });
    expect(
      walkthroughFailureCopy({ kind: 'signed_out', message: 'ignored' }, codex),
    ).toMatchObject({
      title: 'Sign in to Codex again with codex login, then try again.',
      command: 'codex login',
    });
  });

  it('shows the writer’s own message for every other failure', () => {
    expect(
      walkthroughFailureCopy(
        { kind: 'timed_out', message: 'Stopped after 20 minutes.' },
        claude,
      ),
    ).toEqual({
      title: 'The walkthrough took too long.',
      message: 'Stopped after 20 minutes.',
    });
    expect(
      walkthroughFailureCopy({ kind: 'other', message: 'Boom.' }, codex),
    ).toEqual({ title: "The walkthrough didn't finish.", message: 'Boom.' });
  });
});

describe('walkthroughStartFailure', () => {
  it('keeps the writer failure the server refused the start with', () => {
    expect(
      walkthroughStartFailure({
        _tag: 'WalkthroughFailedError',
        kind: 'other',
        message: 'Choose a base branch with commits in common.',
      }),
    ).toEqual({
      kind: 'other',
      message: 'Choose a base branch with commits in common.',
    });
  });

  it('never reads an unrelated error as a walkthrough failure kind', () => {
    expect(
      walkthroughStartFailure({ kind: 'network', message: 'Unreachable' }),
    ).toEqual({
      kind: 'other',
      message: 'Porcelain could not start the walkthrough.',
    });
  });
});

describe('walkthroughStartRequest', () => {
  const pullRequests = [
    { number: 7, headBranch: 'feature', state: 'closed' },
    { number: 8, headBranch: 'feature', state: 'open' },
    { number: 9, headBranch: 'other', state: 'open' },
  ];
  it('keeps the displayed PR in the request when the list is unavailable or loading', () => {
    expect(
      walkthroughStartRequest({
        pullRequests: undefined,
        branch: 'feature',
        displayedRun: { pullRequestNumber: 423 },
        base: 'main',
      }),
    ).toEqual({ base: 'main', pullRequestNumber: 423 });
  });
  it('uses an open PR for this branch and otherwise keeps the displayed target', () => {
    expect(
      walkthroughStartRequest({
        pullRequests,
        branch: 'feature',
        displayedRun: { pullRequestNumber: 423 },
      }),
    ).toEqual({ pullRequestNumber: 8 });
    expect(
      walkthroughStartRequest({
        pullRequests,
        branch: 'main',
        displayedRun: { pullRequestNumber: 423 },
      }),
    ).toEqual({ pullRequestNumber: 423 });
  });
  it('writes without a PR when neither the list nor the displayed run names one', () => {
    expect(
      walkthroughStartRequest({
        pullRequests: undefined,
        branch: 'feature',
        displayedRun: undefined,
      }),
    ).toEqual({});
    expect(
      walkthroughStartRequest({
        pullRequests,
        branch: undefined,
        displayedRun: undefined,
      }),
    ).toEqual({});
    expect(
      walkthroughStartRequest({
        pullRequests,
        branch: 'main',
        displayedRun: undefined,
      }),
    ).toEqual({});
  });
});

describe('richParts', () => {
  it('marks backticked text as code and leaves the rest as text', () => {
    expect(richParts('Run `pnpm check` now')).toEqual([
      { kind: 'text', text: 'Run ' },
      { kind: 'code', text: 'pnpm check' },
      { kind: 'text', text: ' now' },
    ]);
  });

  it('leaves unmatched backticks as text', () => {
    expect(richParts('a ` b')).toEqual([{ kind: 'text', text: 'a ` b' }]);
  });
});

it.each([
  { status: 'running' },
  { status: 'failed', failure: { kind: 'other', message: 'Writer failed' } },
] as const)('keeps ready steps while the newer attempt is $status', (state) => {
  const ready = run({
    status: 'ready',
    content: content({ stops: [stop()] }),
    writtenAt: 'today',
    durationMs: 1,
    costUsd: undefined,
  });
  const phase = walkthroughPhase({
    walkthrough: ready,
    attempt: { ...run(state), id: 'newer' },
    freshness: 'changed',
  });
  expect(phase).toMatchObject({
    kind: 'ready',
    run: { id: 'run', headOid: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' },
    content: { stops: [{ title: 'A step' }] },
    freshness: 'changed',
    attempt: { id: 'newer' },
  });
});

describe('worktreeOpening', () => {
  const settled = (walkthrough: WalkthroughRun | undefined) =>
    worktreeOpening({
      walkthrough: { status: 'read', value: read(walkthrough) },
    });

  it('opens a worktree that has a walkthrough on it, even with no commits', () => {
    expect(settled(run({ status: 'running' }))).toEqual({
      name: 'walkthrough',
      pending: false,
      guided: true,
    });
  });

  it('opens an unguided review without a walkthrough, regardless of branch commits', () => {
    expect(settled(undefined)).toEqual({
      name: 'changes',
      pending: false,
      guided: false,
    });
  });

  it('waits for the walkthrough read, and treats a failed read as settled', () => {
    expect(
      worktreeOpening({
        walkthrough: readingOf(AsyncResult.initial(true), (value) => value),
      }).pending,
    ).toBe(true);
    expect(
      worktreeOpening({
        walkthrough: readingOf(
          AsyncResult.fail(new Error('Offline')),
          (value: WalkthroughRead) => value,
        ),
      }),
    ).toEqual({
      name: 'changes',
      pending: false,
      guided: false,
    });
  });
});

describe('walkthrough page rules', () => {
  it('keeps the ready page while an update runs, and blames the failed attempt’s writer', () => {
    const ready = run({
      status: 'ready',
      content: content(),
      writtenAt: '2026-11-09T00:00:01.000Z',
      durationMs: 1,
      costUsd: undefined,
    });
    const codex = { provider: 'codex', model: 'gpt', effort: 'high' } as const;
    const failure = { kind: 'other', message: 'It stopped.' } as const;
    const phase = (attempt: WalkthroughRun | undefined) => {
      const current = walkthroughPhase({
        walkthrough: ready,
        freshness: 'changed',
        attempt,
      });
      if (current.kind !== 'ready') throw new Error('Expected a ready page.');
      return current;
    };
    const idle = { pending: false, failure: undefined };
    expect(readyUpdate(phase(run({ status: 'running' })), idle)).toEqual({
      updating: true,
      failure: undefined,
    });
    expect(
      readyUpdate(
        phase({ ...run({ status: 'failed', failure }), writer: codex }),
        idle,
      ),
    ).toEqual({ updating: false, failure: { failure, writer: codex } });
    expect(
      readyUpdate(phase(undefined), { pending: false, failure }).failure,
    ).toEqual({ failure, writer: ready.writer });
    expect(failureCopy(failure, undefined).title).toBe(
      "The walkthrough didn't finish.",
    );
  });
});

describe('review code sections', () => {
  const steps = content({
    stops: [
      stop({ paths: ['both.ts'] }),
      stop({ excerpts: [excerpt('old-name.ts')] }),
    ],
  });
  const branch = [
    { path: 'both.ts' },
    { path: 'new-name.ts', oldPath: 'old-name.ts' },
    { path: 'committed-elsewhere.ts' },
  ];
  const worktree = [{ path: 'both.ts' }, { path: 'dirty-elsewhere.ts' }];

  it('gives a step the committed and the uncommitted change of a file changed in both', () => {
    expect(
      reviewCodeSections({ content: steps, branch, worktree }).steps[0],
    ).toEqual({ branch: ['both.ts'], worktree: ['both.ts'] });
  });

  it('follows a rename into the step that cites the old path', () => {
    expect(
      reviewCodeSections({ content: steps, branch, worktree }).steps[1],
    ).toEqual({ branch: ['new-name.ts'], worktree: [] });
  });

  it('leaves only files no step cites outside the steps', () => {
    expect(
      reviewCodeSections({ content: steps, branch, worktree }).outside,
    ).toEqual({
      branch: ['committed-elsewhere.ts'],
      worktree: ['dirty-elsewhere.ts'],
    });
  });

  it('names each uncovered file once, and committed ones only after the branch is read', () => {
    const outside = { branch: ['a.ts', 'b.ts'], worktree: ['b.ts', 'c.ts'] };
    expect(uncoveredPaths(outside, true)).toEqual(['a.ts', 'b.ts', 'c.ts']);
    expect(uncoveredPaths(outside, false)).toEqual(['b.ts', 'c.ts']);
  });

  it('keeps a committed file and its staged rename in the step that cites the new name', () => {
    const renamed = content({
      stops: [stop({ paths: ['new-name.ts'] })],
    });
    const working = [
      {
        path: 'new-name.ts',
        fingerprint: undefined,
        comparisons: [
          {
            scope: 'staged',
            kind: 'renamed',
            oldPath: 'old-name.ts',
            newPath: 'new-name.ts',
            oldMode: '100644',
            newMode: '100644',
            oldOid: 'a'.repeat(40),
            newOid: 'b'.repeat(40),
            supported: true,
          },
        ],
      },
    ] satisfies ReadChangesResponse['changes'];
    expect(
      reviewCodeSections({
        content: renamed,
        branch: [{ path: 'old-name.ts' }],
        worktree: working,
      }),
    ).toEqual({
      steps: [{ branch: ['old-name.ts'], worktree: ['new-name.ts'] }],
      outside: { branch: [], worktree: [] },
    });
  });

  it('puts every changed file outside the steps without a walkthrough', () => {
    expect(
      reviewCodeSections({ content: undefined, branch, worktree }),
    ).toEqual({
      steps: [],
      outside: {
        branch: ['both.ts', 'new-name.ts', 'committed-elsewhere.ts'],
        worktree: ['both.ts', 'dirty-elsewhere.ts'],
      },
    });
  });
});

describe('walkthrough code scopes', () => {
  it.each([
    {
      label: 'uncommitted only',
      branch: [],
      worktree: [{ path: 'dirty.ts' }],
      expected: { branch: [], worktree: ['dirty.ts'] },
    },
    {
      label: 'mixed',
      branch: [{ path: 'committed.ts' }, { path: 'both.ts' }],
      worktree: [
        { path: 'both.ts' },
        { path: 'dirty.ts' },
        { path: 'dirty.ts' },
      ],
      expected: {
        branch: ['committed.ts', 'both.ts'],
        worktree: ['both.ts', 'dirty.ts'],
      },
    },
  ])(
    'selects $label files once in each comparison',
    ({ branch, worktree, expected }) => {
      expect(walkthroughCodeScopes({ branch, worktree })).toEqual(expected);
    },
  );
  it('selects only step files and follows renames in both comparisons', () => {
    const worktree = [
      {
        path: 'renamed-again.ts',
        fingerprint: undefined,
        comparisons: [
          {
            scope: 'staged',
            kind: 'renamed',
            oldPath: 'renamed.ts',
            newPath: 'renamed-again.ts',
            oldMode: '100644',
            newMode: '100644',
            oldOid: 'a'.repeat(40),
            newOid: 'b'.repeat(40),
            supported: true,
          },
        ],
      },
      {
        path: 'outside.ts',
        fingerprint: undefined,
        comparisons: [{ scope: 'untracked', path: 'outside.ts' }],
      },
    ] satisfies ReadChangesResponse['changes'];
    expect(
      walkthroughCodeScopes({
        branch: [
          { path: 'renamed.ts', oldPath: 'old.ts' },
          { path: 'outside.ts' },
        ],
        worktree,
        only: ['old.ts', 'renamed.ts'],
      }),
    ).toEqual({ branch: ['renamed.ts'], worktree: ['renamed-again.ts'] });
    expect(
      walkthroughFileCode(
        { branch: [{ path: 'renamed.ts', oldPath: 'old.ts' }], worktree },
        'renamed-again.ts',
      ),
    ).toEqual({ branch: ['renamed.ts'], worktree: ['renamed-again.ts'] });
  });
});

it('explains missing PR evidence once with shared web and mobile copy and clears on a matching run', () => {
  const ready = run({ status: 'running' });
  expect(
    walkthroughEvidenceNotice({
      ...ready,
      evidenceUnavailable: 'head_mismatch',
    }),
  ).toBe(
    'Screenshots and checks are not shown: the pull request is at another commit. Push, then update.',
  );
  expect(
    walkthroughEvidenceNotice({
      ...ready,
      evidenceUnavailable: 'github_account',
    }),
  ).toBe(
    'Screenshots and checks are not shown: choose a GitHub account for this project, then update.',
  );
  expect(
    walkthroughEvidenceNotice({
      ...ready,
      evidenceUnavailable: 'github_unavailable',
    }),
  ).toBe(
    'Screenshots and checks are not shown: GitHub could not be reached. Try updating later.',
  );
  expect(walkthroughEvidenceNotice(ready)).toBeUndefined();
});

describe('walkthrough update status', () => {
  const saved = () => ({
    ...run({
      status: 'ready',
      content: content(),
      writtenAt: '2026-11-12T12:00:00Z',
      durationMs: 1,
      costUsd: undefined,
    }),
    id: 'saved',
    createdAt: '2026-11-12T11:00:00Z',
  });
  const accepted = () => ({
    ...run({ status: 'queued' }),
    id: 'accepted',
    createdAt: '2026-11-12T12:00:00Z',
  });

  it('keeps an accepted update visible between the request finishing and the next server read', () => {
    const before = walkthroughPhase(read(saved(), true));
    const phase = acknowledgedWalkthroughPhase(before, accepted());
    expect(phase).toMatchObject({
      kind: 'ready',
      run: { id: 'saved' },
      attempt: { id: 'accepted', state: { status: 'queued' } },
    });
    const observed = walkthroughPhase({
      walkthrough: saved(),
      attempt: { ...accepted(), state: { status: 'running' } },
      freshness: 'changed',
    });
    expect(acknowledgedWalkthroughPhase(observed, accepted())).toMatchObject({
      attempt: { state: { status: 'running' } },
    });
    const complete = walkthroughPhase(
      read({ ...saved(), id: 'accepted', createdAt: accepted().createdAt }),
    );
    expect(acknowledgedWalkthroughPhase(complete, accepted())).toMatchObject({
      kind: 'ready',
      run: { id: 'accepted' },
      attempt: undefined,
    });
    expect(
      acknowledgedWalkthroughPhase({ kind: 'unwritten' }, accepted()),
    ).toMatchObject({ kind: 'writing', run: { id: 'accepted' } });
  });

  it('does not replace a newer server attempt or a different branch with an old acknowledgement', () => {
    const newer = walkthroughPhase({
      walkthrough: saved(),
      attempt: {
        ...accepted(),
        id: 'newer',
        createdAt: '2026-11-12T13:00:00Z',
      },
      freshness: 'changed',
    });
    expect(acknowledgedWalkthroughPhase(newer, accepted())).toEqual(newer);
    const other = walkthroughPhase(read({ ...saved(), branch: 'other' }));
    expect(acknowledgedWalkthroughPhase(other, accepted())).toEqual(other);
  });

  it('retains the stopped stage and real log on failure without claiming completion', () => {
    const stopped = {
      ...accepted(),
      state: {
        status: 'failed',
        failure: { kind: 'other', message: 'Writer disconnected.' },
      } as const,
      progress: [
        {
          stage: 'queued' as const,
          at: '2026-11-12T12:00:00Z',
          message: 'Captured the change.',
        },
        {
          stage: 'writing' as const,
          at: '2026-11-12T12:00:01Z',
          message: 'Claude is writing.',
        },
        {
          stage: 'failed' as const,
          at: '2026-11-12T12:00:02Z',
          message: 'Writer disconnected.',
        },
      ],
    };
    const status = walkthroughProgress(stopped, false);
    expect(status).toMatchObject({
      label: 'Update failed',
      completed: 3,
      total: 5,
      active: false,
    });
    expect(status.entries.at(-1)?.message).toBe('Writer disconnected.');
    expect(walkthroughProgress(stopped, false, true).label).toBe(
      'Writing failed',
    );
    expect(walkthroughProgress(saved(), false)).toMatchObject({
      label: 'Walkthrough saved',
      completed: 5,
      active: false,
      entries: [],
    });
    expect(walkthroughProgress(saved(), true)).toMatchObject({
      label: 'Requesting update',
      completed: 0,
      active: true,
    });
  });

  it('shows what the writer is doing only while it is writing', () => {
    const writing = {
      ...accepted(),
      state: { status: 'running' } as const,
      progress: [
        {
          stage: 'writing' as const,
          at: '2026-11-12T12:00:01Z',
          message: 'Claude is writing.',
        },
      ],
    };
    const activity = { runId: writing.id, message: 'Reading notes.md' };
    expect(walkthroughProgress(writing, false, false, activity).activity).toBe(
      'Reading notes.md',
    );
    expect(
      walkthroughProgress(writing, true, false, activity).activity,
    ).toBeUndefined();
    expect(
      walkthroughProgress(writing, false, false, {
        runId: 'an earlier run',
        message: 'Reading notes.md',
      }).activity,
    ).toBeUndefined();
    expect(
      walkthroughProgress(
        {
          ...writing,
          progress: [
            ...writing.progress,
            {
              stage: 'validating' as const,
              at: '2026-11-12T12:00:09Z',
              message: 'Checking.',
            },
          ],
        },
        false,
        false,
        activity,
      ).activity,
    ).toBeUndefined();
  });

  it('describes verified freshness and stays silent when it could not check', () => {
    expect(walkthroughFreshnessText('current')).toBe(
      'Up to date with the current work.',
    );
    expect(walkthroughFreshnessText('unknown')).toBeUndefined();
    expect(walkthroughFreshnessText('changed')).toBe(
      'The work changed after this walkthrough’s snapshot. Update to include the latest changes.',
    );
  });
});

it('shows a start failure only before a page exists and retains the failed run identity', () => {
  const failure = { kind: 'signed_out', message: 'Sign in again.' } as const;
  expect(initialWriteFailure({ kind: 'unwritten' }, failure)).toEqual({
    failure: { kind: 'signed_out', message: 'Sign in again.' },
    run: undefined,
  });
  const failed = run({ status: 'failed', failure });
  expect(
    initialWriteFailure({ kind: 'failed', run: failed, failure }, failure),
  ).toMatchObject({ run: { id: 'run' }, failure: { kind: 'signed_out' } });
  expect(initialWriteFailure({ kind: 'unwritten' }, undefined)).toBeUndefined();
  expect(
    initialWriteFailure(
      { kind: 'writing', run: run({ status: 'running' }) },
      failure,
    ),
  ).toBeUndefined();
});

describe('calls', () => {
  const option = (label: string, implemented: boolean) => ({
    label,
    effect: '',
    implemented,
  });
  const decision = {
    question: 'Keep it?',
    options: [option('Keep', true), option('Replace', false)],
  };
  const calls = content({
    stops: [
      stop(),
      { ...stop(), attention: { ...attention, decision } },
      { ...stop(), attention },
      { ...stop(), attention: { ...attention, decision } },
    ],
  });

  it('waits for the decisions, then names the first call nobody settled', () => {
    expect(undecidedCallStep(calls, undefined)).toBe('reading');
    expect(undecidedCallStep(calls, undefined, true)).toBe('unreadable');
    expect(undecidedCallStep(calls, [])).toBe(2);
    expect(undecidedCallStep(calls, [{ step: 2 }])).toBe(4);
    expect(undecidedCallStep(calls, [{ step: 2 }, { step: 4 }])).toBe(
      undefined,
    );
    expect(undecidedCallStep(content({ stops: [stop()] }), undefined)).toBe(
      undefined,
    );
  });

  it('never calls a decision against the change done', () => {
    expect(callState(decision, undefined)).toBe('open');
    expect(callState(decision, { option: 'Keep' })).toBe('decided');
    expect(callState(decision, { option: 'Replace' })).toBe('needs-commit');
    expect(callState(decision, {})).toBe('decided');
  });
});
