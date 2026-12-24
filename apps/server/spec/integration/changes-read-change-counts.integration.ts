import { readChangeCountsResponseSchema } from '@porcelain/contracts/changes';
import { Schema } from 'effect';
import { expect } from 'vite-plus/test';
import { test } from '../kit/server-test.ts';

test('the change counts count each changed file once and leave out a worktree that cannot be read', async ({
  session,
}) => {
  const { path } = session.fixture.readme;
  await session.git('add', path);
  await session.writeFile(path, 'Staged and changed again\n');
  await session.writeFile('new.txt', 'New\n');
  const missing = '0'.repeat(32);

  const response = await session.send({
    method: 'GET',
    path: `/api/change-counts?worktreeIds=${session.worktreeId},${missing}`,
  });

  expect(response.status).toBe(200);
  expect(
    Schema.decodeUnknownSync(readChangeCountsResponseSchema)(response.body)
      .counts,
  ).toEqual([{ worktreeId: session.worktreeId, changedFiles: 2 }]);
});
