import { expect, it } from '@effect/vitest';
import { Effect } from 'effect';
import type { GitActionReceipt } from '@porcelain/git-actions/models';
import { GitActionReceiptStore } from '@porcelain/git-actions/ports';
import { inMemoryGitActionReceiptStoreLayer } from './in-memory-git-action-receipt-store.ts';

function running(requestId: string): GitActionReceipt {
  return {
    requestId,
    projectId: 'project',
    worktreeId: 'worktree',
    action: 'fetch',
    intent: { action: 'fetch', remoteName: 'origin', sourceRef: 'main' },
    expected: { upstream: {} },
    state: 'running',
    progress: [],
    refreshRequired: false,
    acceptedAt: '2026-09-23T09:00:00.000Z',
  };
}

it.effect(
  'forgets the oldest finished action once full, and never one still running',
  () =>
    Effect.gen(function* () {
      const store = yield* GitActionReceiptStore;
      yield* store.accept(running('long'));
      yield* store.accept(running('old'));
      yield* store.save({ ...running('old'), state: 'succeeded' });
      yield* store.accept(running('recent'));
      yield* store.save({ ...running('recent'), state: 'succeeded' });
      yield* store.accept(running('new'));

      expect(yield* store.read({ requestId: 'long' })).toEqual(running('long'));
      expect(yield* store.read({ requestId: 'old' })).toBeUndefined();
      expect(yield* store.read({ requestId: 'recent' })).toMatchObject({
        state: 'succeeded',
      });
    }).pipe(
      Effect.provide(inMemoryGitActionReceiptStoreLayer({ maxReceipts: 3 })),
    ),
);
