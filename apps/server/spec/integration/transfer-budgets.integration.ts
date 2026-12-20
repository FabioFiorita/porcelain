import { CHANGED_PATHS, COMMITS_PER_PAGE } from '@porcelain/contracts/shared';
import { listCommitsResponseSchema } from '@porcelain/contracts/changes';
import { changesPayloadSchema } from '@porcelain/contracts/changes';
import { readWalkthroughResponseSchema } from '@porcelain/contracts/walkthroughs';
import { Schema } from 'effect';
import { expect } from 'vite-plus/test';
import {
  LARGE_REPOSITORY,
  seedLargeBranch,
  seedLargeChanges,
  seedLargeHistory,
} from '../kit/large-repository.ts';
import { read, worktreePath } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import type { HttpRequest, Session } from '../kit/session.ts';

const BUDGET_BYTES = {
  historyPage: { wire: 2_700, json: 28_500 },
  walkthrough: { wire: 2_000, json: 14_000 },
  changes: { wire: 95_000, json: 390_000 },
};
const HISTORY_FIRST_PAGE = 50;

async function transferred(session: Session, request: HttpRequest) {
  const response = await session.read({
    ...request,
    headers: { 'accept-encoding': 'br, gzip' },
  });
  expect(response.headers['content-encoding']).toBe('br');
  return {
    wire: response.wireBytes ?? 0,
    json: Buffer.byteLength(JSON.stringify(response.body)),
    body: response.body,
  };
}

test('a history page of a long, merged history stays within its byte budget', async ({
  session,
}) => {
  seedLargeHistory(session.repository);

  const page = await transferred(session, {
    method: 'GET',
    path: worktreePath(session, '/commits'),
  });

  const body = Schema.decodeUnknownSync(listCommitsResponseSchema)(page.body);
  expect(body.commits).toHaveLength(HISTORY_FIRST_PAGE);
  expect(HISTORY_FIRST_PAGE).toBeLessThan(COMMITS_PER_PAGE);
  expect(page.wire).toBeLessThanOrEqual(BUDGET_BYTES.historyPage.wire);
  expect(page.json).toBeLessThanOrEqual(BUDGET_BYTES.historyPage.json);
});

test('a ready walkthrough of a wide branch stays within its byte budget', async ({
  session,
}) => {
  await session.installCodingTool();
  await seedLargeBranch(session.repository, 'transfer-base');
  const path = `/api/worktrees/${session.worktreeId}/walkthrough`;
  await read(session, {
    method: 'POST',
    path,
    body: { base: 'refs/heads/transfer-base' },
  });
  await expect
    .poll(
      async () =>
        Schema.decodeUnknownSync(readWalkthroughResponseSchema)(
          await read(session, { method: 'GET', path }),
        ).walkthrough?.state.status,
      { timeout: 20_000 },
    )
    .toBe('ready');

  const walkthrough = await transferred(session, {
    method: 'GET',
    path,
  });

  const state = Schema.decodeUnknownSync(readWalkthroughResponseSchema)(
    walkthrough.body,
  ).walkthrough?.state;
  if (state?.status !== 'ready')
    throw new Error('Expected a ready Walkthrough');
  const files = state.content.stops.flatMap((stop) =>
    stop.blocks.flatMap((block) => (block.kind === 'files' ? block.files : [])),
  );
  expect(files).toEqual(
    expect.arrayContaining(
      Array.from({ length: LARGE_REPOSITORY.branchChanges }, (_, index) => ({
        path: `feature/step-${index}/change.ts`,
        note: 'Changed',
      })),
    ),
  );
  expect(walkthrough.wire).toBeLessThanOrEqual(BUDGET_BYTES.walkthrough.wire);
  expect(walkthrough.json).toBeLessThanOrEqual(BUDGET_BYTES.walkthrough.json);
});

test('the changes list of a worktree with more changes than it lists stays within its byte budget', async ({
  session,
}) => {
  await seedLargeChanges(session.repository);

  const changes = await transferred(session, {
    method: 'GET',
    path: worktreePath(session, '/changes'),
  });

  const body = Schema.decodeUnknownSync(changesPayloadSchema)(changes.body);
  expect(body.changes).toHaveLength(CHANGED_PATHS);
  expect(body.omittedChanges).toBeDefined();
  expect(
    LARGE_REPOSITORY.dirtyTracked + LARGE_REPOSITORY.dirtyUntracked,
  ).toBeGreaterThan(CHANGED_PATHS);
  expect(changes.wire).toBeLessThanOrEqual(BUDGET_BYTES.changes.wire);
  expect(changes.json).toBeLessThanOrEqual(BUDGET_BYTES.changes.json);
});
