import { operationStoreFixture } from '../../../../spec/kit/operation-store.ts';

import { Effect, Fiber } from 'effect';
import { expect, it } from 'vite-plus/test';
import type {
  RunGitActionRequest,
  RunGitActionResponse,
} from '@porcelain/contracts/git-actions';
import { operationKey } from './operations.ts';

const scope = {
  projectId: '11111111-1111-4111-8111-111111111111',
  worktreeId: '0123456789abcdef0123456789abcdef',
};
const requestId = '22222222-2222-4222-8222-222222222222';
const nextId = '33333333-3333-4333-8333-333333333333';
const request: RunGitActionRequest = {
  requestId,
  input: {
    action: 'fetch',
    remoteName: 'origin',
    sourceRef: 'refs/heads/main',
  },
  expected: {
    headOid: undefined,
    branch: undefined,
    inProgress: undefined,
    mergeHeadOid: undefined,
  },
};
const receipt: RunGitActionResponse = {
  ...scope,
  requestId,
  action: 'fetch',
  state: 'running',
  progress: [],
  acceptedAt: '2026-10-05T10:00:00.000Z',
};
const key = operationKey(scope, 'fetch');
it('refuses foreign and regressing receipts without changing a confirmed operation', async () => {
  const { store } = operationStoreFixture();
  await Effect.runPromise(store.set(key, { ...scope, requestId, request }));
  expect(
    await Effect.runPromise(store.accept({ ...receipt, requestId: nextId })),
  ).toBe(false);
  expect(
    await Effect.runPromise(store.accept({ ...receipt, projectId: nextId })),
  ).toBe(false);
  expect(
    await Effect.runPromise(store.accept({ ...receipt, state: 'succeeded' })),
  ).toBe(true);
  expect(await Effect.runPromise(store.accept(receipt))).toBe(false);
  expect(store.state.value.operations.get(key)?.receipt?.state).toBe(
    'succeeded',
  );
});

it('rejects the old waiter when its retained request is replaced', async () => {
  const { store, fiber } = await waitingOperation();
  await Effect.runPromise(
    store.set(key, {
      ...scope,
      requestId: nextId,
      request: { ...request, requestId: nextId },
    }),
  );
  await expect(Effect.runPromise(Fiber.join(fiber))).rejects.toThrow(
    'connected context changed',
  );
  expect(store.state.value.operations.get(key)?.requestId).toBe(nextId);
});

it('interrupts waiting without forgetting the operation', async () => {
  const { store, fiber } = await waitingOperation();
  await Effect.runPromise(Fiber.interrupt(fiber));
  expect(store.state.value.operations.get(key)?.request).toEqual(request);
  expect(
    await Effect.runPromise(store.accept({ ...receipt, state: 'succeeded' })),
  ).toBe(true);
  await expect(
    Effect.runPromise(store.wait(key, requestId)),
  ).resolves.toMatchObject({ requestId, state: 'succeeded' });
});

async function waitingOperation() {
  const { store } = operationStoreFixture();
  await Effect.runPromise(store.set(key, { ...scope, requestId, request }));
  return { store, fiber: Effect.runFork(store.wait(key, requestId)) };
}
