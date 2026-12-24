import { expect, it } from 'vite-plus/test';
import {
  closingFiles,
  reviewItemsIn,
  reviewProgress,
} from './review-progress.ts';

const item = (path: string, reviewStatus: 'reviewed' | 'stale') => ({
  path,
  fingerprint: path,
  reviewStatus,
});

it('counts a file in the last step that shows it, on both sides of a commit', () => {
  const [first, last] = closingFiles([
    { branch: ['a.ts', 'b.ts'], worktree: [] },
    { branch: ['b.ts'], worktree: ['b.ts'] },
  ]);
  expect(first).toEqual({ branch: ['a.ts'], worktree: [] });
  const items = {
    branch: [item('a.ts', 'reviewed'), item('b.ts', 'reviewed')],
    worktree: [item('b.ts', 'stale')],
  };
  expect(reviewProgress(reviewItemsIn(items, first!))).toEqual({
    done: 1,
    total: 1,
    left: 0,
  });
  expect(reviewProgress(reviewItemsIn(items, last!))).toEqual({
    done: 0,
    total: 1,
    left: 1,
  });
});
