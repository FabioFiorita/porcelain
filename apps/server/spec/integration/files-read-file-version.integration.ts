import { expect } from 'vite-plus/test';
import { apiError } from '../kit/answers.ts';
import { worktreePath } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import { type Session } from '../kit/session.ts';

function version(session: Session, path: string, objectId: string) {
  return session.send({
    method: 'GET',
    path: worktreePath(session, '/file-version'),
    query: { path, objectId },
  });
}

const changed = apiError(
  409,
  'Conflict',
  'Content changed; retry the operation',
  'content_changed',
);

test('a diff can open both whole files by the ids Git gave them, committed or only on disk', async ({
  session,
}) => {
  const { path, committed, changed: edited } = session.fixture.readme;
  const before = (await session.git('rev-parse', `HEAD:${path}`)).trim();
  const after = (await session.git('hash-object', path)).trim();

  const answers = [
    await version(session, path, before),
    await version(session, path, after),
  ];

  expect(answers.map((answer) => [answer.status, answer.body])).toStrictEqual([
    [
      200,
      { worktreeId: session.worktreeId, objectId: before, text: committed },
    ],
    [200, { worktreeId: session.worktreeId, objectId: after, text: edited }],
  ]);
});

test('a file that changed after its diff was read is refused, never answered with the newer text', async ({
  session,
}) => {
  const { path } = session.fixture.readme;
  const seen = (await session.git('hash-object', path)).trim();
  await session.writeFile(path, 'Written after the diff was read\n');

  const answer = await version(session, path, seen);

  expect([answer.status, answer.body]).toStrictEqual([409, changed]);
});
