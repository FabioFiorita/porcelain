import { chmod } from 'node:fs/promises';
import { join } from 'node:path';
import * as Schema from 'effect/Schema';
import { organizeBranchDiffResponseSchema } from '@porcelain/contracts/changes';
import { expect } from 'vite-plus/test';
import { apiError } from '../kit/answers.ts';
import { worktreePath } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import { record, type Session } from '../kit/session.ts';

const organize = (session: Session, model: string) =>
  session.send({
    method: 'POST',
    path: worktreePath(session, '/branch-changes/organize'),
    body: { model },
  });

test('a branch that only moves files is organized without asking an agent, and any other, also a file made executable, needs an installed one', async ({
  session,
}) => {
  const commit = async (message: string) => {
    await session.git('add', '-A');
    await session.git('commit', '-m', message);
  };
  await session.writeFile('call.ts', 'export const call = 1;\n');
  await commit('Before');
  await session.git('switch', '-c', 'feature');
  await session.rename('call.ts', 'room.ts');
  await commit('Move');

  const moved = await organize(session, 'claude:haiku');

  expect(moved.status).toBe(200);
  expect(
    Schema.decodeUnknownSync(organizeBranchDiffResponseSchema)(
      record(moved.body),
    ).groups.map(({ look, paths }) => ({ look, paths })),
  ).toEqual([{ look: false, paths: ['room.ts'] }]);

  await chmod(join(session.repository, 'room.ts'), 0o755);
  await commit('Make it executable');

  const missing = await organize(session, 'claude:haiku');
  const unsupported = await organize(session, 'haiku');

  expect(missing.status).toBe(422);
  expect(missing.body).toStrictEqual(
    apiError(
      422,
      'Unprocessable Entity',
      'The selected coding CLI is not installed.',
    ),
  );
  expect(unsupported.status).toBe(422);
  expect(unsupported.body).toStrictEqual(
    apiError(
      422,
      'Unprocessable Entity',
      'The selected model cannot organize a diff.',
    ),
  );
});
