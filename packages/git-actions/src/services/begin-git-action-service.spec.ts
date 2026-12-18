import { Effect } from 'effect';
import { expect, it } from 'vite-plus/test';
import { sampleReceipt } from '../../spec/fixtures/git-action-samples.ts';
import { InMemoryGitActionReceiptStore } from '../../spec/fakes/in-memory-git-action-receipt-store.ts';
import { GitActionReceiptStore } from '../ports/git-action-receipt-store.ts';
import { BeginGitActionService } from './begin-git-action-service.ts';

function begin(store: InMemoryGitActionReceiptStore) {
  return Effect.runSync(
    BeginGitActionService.pipe(
      Effect.provide(BeginGitActionService.layer),
      Effect.provideService(GitActionReceiptStore, store),
    ),
  );
}

it('starts an accepted action from what the person asked for', async () => {
  const receipt = sampleReceipt();
  const service = begin(new InMemoryGitActionReceiptStore([receipt]));
  expect(
    await Effect.runPromise(
      service.execute({
        requestId: receipt.requestId,
        acceptedAt: receipt.acceptedAt,
      }),
    ),
  ).toMatchObject({
    kind: 'ready',
    run: { requestId: receipt.requestId, intent: receipt.intent },
  });
});

it('does not start an action that already finished', async () => {
  const receipt = sampleReceipt({
    state: 'succeeded',
    finishedAt: '2026-10-05T00:00:00.000Z',
  });
  const store = new InMemoryGitActionReceiptStore([receipt]);
  const service = begin(store);
  expect(
    await Effect.runPromise(
      service.execute({
        requestId: receipt.requestId,
        acceptedAt: receipt.acceptedAt,
      }),
    ),
  ).toEqual({ kind: 'unavailable' });
  expect(
    await Effect.runPromise(store.read({ requestId: receipt.requestId })),
  ).toEqual(receipt);
});
