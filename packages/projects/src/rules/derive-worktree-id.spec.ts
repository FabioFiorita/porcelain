import { describe, expect, it } from 'vite-plus/test';
import { deriveWorktreeId } from './derive-worktree-id.ts';

const projectId = '3f2a9c1e-0000-4000-8000-000000000001';
const length = 32;

describe('deriveWorktreeId', () => {
  it('keeps the identifier that earlier versions stored', () => {
    expect(deriveWorktreeId(projectId, 'worktree-metadata-1', length)).toBe(
      '5462fe0b34ba93ff5684dcdcc0254389',
    );
  });
});
