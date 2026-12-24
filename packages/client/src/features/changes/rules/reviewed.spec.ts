import { describe, expect, it } from 'vite-plus/test';
import {
  applyReviewedIntents,
  bulkMarkPlan,
  bulkMarkReport,
  bulkReportText,
  completionRefusal,
  inChunks,
  markAllPlan,
} from './reviewed.ts';

const entry = (
  path: string,
  fingerprint: string | undefined,
  reviewStatus: 'unreviewed' | 'reviewed' | 'stale',
) => ({
  path,
  fingerprint,
  comparisons: [{ scope: 'untracked' as const, path }],
  environmentId: '00000000-0000-4000-8000-000000000000',
  worktreeId: 'w'.repeat(32),
  statusToken: 'token',
  reviewStatus,
});

describe('bulkMarkPlan', () => {
  it('marks each path once with the fingerprint the user saw, including files changed since their mark', () => {
    expect(
      bulkMarkPlan([
        entry('a.ts', 'seen-a', 'unreviewed'),
        entry('b.ts', 'seen-b', 'stale'),
        entry('a.ts', 'seen-a', 'unreviewed'),
      ]).files,
    ).toEqual([
      { path: 'a.ts', fingerprint: 'seen-a' },
      { path: 'b.ts', fingerprint: 'seen-b' },
    ]);
  });

  it('skips files already reviewed and files whose state could not be established', () => {
    expect(
      bulkMarkPlan([
        entry('done.ts', 'seen', 'reviewed'),
        entry('unknown.ts', undefined, 'unreviewed'),
      ]),
    ).toEqual({
      files: [],
      report: {
        marked: [],
        failed: [],
        skipped: [
          { path: 'done.ts', reason: 'already-reviewed' },
          { path: 'unknown.ts', reason: 'not-fingerprintable' },
        ],
      },
    });
  });
});

describe('bulkMarkReport', () => {
  it('reports the files the server marked and names each file it refused', () => {
    const plan = bulkMarkPlan([
      entry('a.ts', 'seen-a', 'unreviewed'),
      entry('src/gone.ts', 'seen-gone', 'unreviewed'),
      entry('src/moved.ts', 'seen-moved', 'unreviewed'),
      entry('done.ts', 'seen-done', 'reviewed'),
    ]);
    expect(
      bulkMarkReport(plan, [
        { path: 'src/gone.ts', reason: 'missing' },
        { path: 'src/moved.ts', reason: 'stale' },
      ]),
    ).toEqual({
      marked: ['a.ts'],
      skipped: [{ path: 'done.ts', reason: 'already-reviewed' }],
      failed: [
        {
          path: 'src/gone.ts',
          message: 'gone.ts is no longer in the change list.',
        },
        {
          path: 'src/moved.ts',
          message: 'moved.ts changed since it was shown.',
        },
      ],
    });
  });
});

describe('bulkReportText', () => {
  it('counts only unavailable files as skipped on a repeat attempt', () => {
    expect(
      bulkReportText({
        marked: [],
        skipped: [
          ...['a.ts', 'b.ts', 'c.ts'].map((path) => ({
            path,
            reason: 'already-reviewed' as const,
          })),
          { path: 'scripts/large-sample.txt', reason: 'not-fingerprintable' },
        ],
        failed: [],
      }),
    ).toBe('No files marked. Skipped 1. 3 already reviewed.');
  });
});

describe('completion availability', () => {
  it('distinguishes unavailable fingerprints from actual write conflicts', () => {
    expect(
      completionRefusal({
        marked: ['a.ts'],
        skipped: [
          { path: 'scripts/large-sample.txt', reason: 'not-fingerprintable' },
        ],
        failed: [],
      }),
    ).toEqual({
      title: 'Some files cannot be marked reviewed',
      description:
        'Marked 1 file. Skipped 1. scripts/large-sample.txt cannot be marked reviewed because its fingerprint is unavailable (too large or unreadable). This stop stays open until every file can be marked reviewed.',
      type: 'warning',
    });
    expect(
      completionRefusal({
        marked: [],
        skipped: [],
        failed: [{ path: 'a.ts', message: 'a.ts changed since it was shown.' }],
      }),
    ).toEqual({
      title: 'Could not mark reviewed',
      description: 'a.ts changed since it was shown.',
      type: 'error',
    });
    expect(
      completionRefusal({
        marked: [],
        skipped: [],
        failed: ['a.ts', 'b.ts'].map((path) => ({ path, message: 'stale' })),
      }),
    ).toEqual({
      title: 'Some files changed before they were marked',
      description: 'No files marked. 2 failed.',
      type: 'error',
    });
    expect(
      completionRefusal({
        marked: ['a.ts'],
        skipped: [{ path: 'large.txt', reason: 'not-fingerprintable' }],
        failed: [{ path: 'b.ts', message: 'stale' }],
      }),
    ).toEqual({
      title: 'Some files cannot be marked reviewed',
      description:
        'Marked 1 file. Skipped 1. 1 failed. large.txt cannot be marked reviewed because its fingerprint is unavailable (too large or unreadable). This stop stays open until every file can be marked reviewed.',
      type: 'error',
    });
    expect(
      completionRefusal({
        marked: [],
        skipped: [{ path: 'a.ts', reason: 'already-reviewed' }],
        failed: [],
      }),
    ).toBeUndefined();
  });
});

describe('markAllPlan', () => {
  it('offers to unmark exactly the reviewed files once nothing is left to mark', () => {
    expect(
      markAllPlan([
        entry('a.ts', 'seen-a', 'reviewed'),
        entry('b.ts', undefined, 'unreviewed'),
      ]),
    ).toMatchObject({
      reviewedPaths: ['a.ts'],
      unmarking: true,
      blocked: false,
      label: 'Unmark all',
      text: 'Unmark all',
    });
  });

  it.each([
    [[entry('a.ts', 'seen-a', 'stale')], 'Mark all 1 file reviewed'],
    [
      [
        entry('a.ts', 'seen-a', 'unreviewed'),
        entry('b.ts', 'seen-b', 'stale'),
        entry('c.ts', 'seen-c', 'reviewed'),
      ],
      'Mark all 2 files reviewed',
    ],
  ])('names how many files it marks: %#', (entries, label) => {
    expect(markAllPlan(entries)).toMatchObject({
      unmarking: false,
      blocked: false,
      label,
      text: 'Mark all reviewed',
    });
  });

  it('refuses when no file can be marked', () => {
    expect(markAllPlan([entry('a.ts', undefined, 'unreviewed')])).toEqual({
      entries: [entry('a.ts', undefined, 'unreviewed')],
      reviewedPaths: [],
      unmarking: false,
      blocked: true,
      label: 'No files can be marked reviewed',
      text: 'No reviewable files',
    });
  });
});

it('reapplies a pending mark over a confirmed reply while preserving unrelated server marks', () => {
  const confirmed = {
    worktreeId: 'worktree',
    marks: [
      {
        path: 'server.md',
        fingerprint: 'confirmed',
        reviewedAt: 'server-time',
      },
    ],
  };
  const result = applyReviewedIntents(confirmed, [
    {
      changes: [{ path: 'pending.md', fingerprint: 'pending' }],
      reviewedAt: 'pending-time',
    },
  ]);
  expect(result.marks).toEqual([
    { path: 'server.md', fingerprint: 'confirmed', reviewedAt: 'server-time' },
    { path: 'pending.md', fingerprint: 'pending', reviewedAt: 'pending-time' },
  ]);
  expect(confirmed.marks.map((mark) => mark.path)).toEqual(['server.md']);
});
it('applies pending path edits in admission order, including an unmark followed by another mark', () => {
  expect(
    applyReviewedIntents(
      {
        worktreeId: 'worktree',
        marks: [
          { path: 'file.md', fingerprint: 'old', reviewedAt: 'old-time' },
        ],
      },
      [
        {
          changes: [{ path: 'file.md' }],
          reviewedAt: 'unmark-time',
        },
        {
          changes: [{ path: 'file.md', fingerprint: 'new' }],
          reviewedAt: 'new-time',
        },
      ],
    ).marks,
  ).toEqual([{ path: 'file.md', fingerprint: 'new', reviewedAt: 'new-time' }]);
});

describe('inChunks', () => {
  it('asks for more marks than one request holds in consecutive requests', () => {
    const files = Array.from({ length: 4001 }, (_, index) => index);
    const chunks = inChunks(files, 2000);
    expect(chunks.map((chunk) => chunk.length)).toEqual([2000, 2000, 1]);
    expect(chunks.flat()).toEqual(files);
  });
});
