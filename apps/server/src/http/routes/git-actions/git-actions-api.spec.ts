import { Effect, Layer } from 'effect';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import { openHttpApplication } from '@porcelain/server/kit/http';
import { GenerateCommitDraftUseCase } from '../../../use-cases/git-actions/generate-commit-draft.ts';
import { ListCommitModelsUseCase } from '../../../use-cases/git-actions/list-commit-models.ts';
import { ReadGitActionReceiptUseCase } from '../../../use-cases/git-actions/read-git-action-receipt.ts';
import { RunGitActionUseCase } from '../../../use-cases/git-actions/run-git-action.ts';
import { gitActionsRoutes } from './git-actions-api.ts';

const worktreeId = '0123456789abcdef0123456789abcdef';
const requestId = '8d349263-380b-4f05-946c-09f8220e5c93';
const receipt = {
  projectId: '24f5e56c-3bf6-4cf2-bf34-2d3b58023d53',
  worktreeId,
  requestId,
  action: 'fetch' as const,
  state: 'running' as const,
  progress: [],
  acceptedAt: '2026-10-05T05:00:00.000Z',
};
const request = {
  requestId,
  input: {
    action: 'fetch',
    remoteName: 'origin',
    sourceRef: 'refs/heads/main',
  },
  expected: {
    headOid: null,
    branch: null,
    inProgress: null,
    mergeHeadOid: null,
  },
};
const opened: Awaited<ReturnType<typeof openHttpApplication>>[] = [];

afterEach(async () => {
  for (const server of opened.splice(0)) await server.close();
});

async function serverFor(
  state:
    | 'running'
    | 'succeeded'
    | 'no-change'
    | 'rejected'
    | 'conflicted'
    | 'interrupted',
  captured: unknown[] = [],
) {
  const routes = gitActionsRoutes.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.mock(RunGitActionUseCase, {
          execute: (input) => {
            captured.push(input);
            return Effect.succeed({ ...receipt, state });
          },
        }),
        Layer.mock(ListCommitModelsUseCase, {}),
        Layer.mock(GenerateCommitDraftUseCase, {}),
        Layer.mock(ReadGitActionReceiptUseCase, {}),
      ),
    ),
  );
  const server = await openHttpApplication(routes, { kind: 'owner' });
  opened.push(server);
  return server;
}

describe('Git action native HTTP contract', () => {
  it.each([
    ['running', 202],
    ['succeeded', 200],
    ['no-change', 200],
    ['rejected', 409],
    ['conflicted', 409],
    ['interrupted', 503],
  ] as const)(
    'returns %s receipts at the original status %i',
    async (state, status) => {
      const captured: unknown[] = [];
      const server = await serverFor(state, captured);
      const response = await server.send({
        method: 'POST',
        path: `/api/worktrees/${worktreeId}/git/actions`,
        body: request,
      });
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({ ...receipt, state });
      expect(captured).toEqual([
        {
          ...request,
          worktreeId,
          expected: {
            headOid: undefined,
            branch: undefined,
            inProgress: undefined,
            mergeHeadOid: undefined,
          },
        },
      ]);
    },
  );

  it('applies the stash index default and refuses a forged request field before invoking the use case', async () => {
    const captured: unknown[] = [];
    const server = await serverFor('running', captured);
    const stashing = {
      ...request,
      input: { action: 'stash-apply', stashOid: 'a'.repeat(40) },
    };
    const valid = await server.send({
      method: 'POST',
      path: `/api/worktrees/${worktreeId}/git/actions`,
      body: stashing,
    });
    expect(valid.status).toBe(202);
    expect(captured).toMatchObject([
      { input: { action: 'stash-apply', restoreIndex: false } },
    ]);
    const forged = await server.send({
      method: 'POST',
      path: `/api/worktrees/${worktreeId}/git/actions`,
      body: { ...stashing, caller: 'owner' },
    });
    expect(forged.status).toBe(400);
    expect(captured).toHaveLength(1);
  });
});
