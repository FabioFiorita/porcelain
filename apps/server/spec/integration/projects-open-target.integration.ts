import { expect } from 'vite-plus/test';
import { apiError } from '../kit/answers.ts';
import { askServerOwner } from '../kit/owner.ts';
import { test } from '../kit/server-test.ts';

const openTarget = (query: Record<string, string>) =>
  `/open-target?${new URLSearchParams(query).toString()}`;

test('a folder or a GitHub pull request link resolves to the worktree that shows it, for a paired device and for the owner', async ({
  session,
}) => {
  await session.git(
    'remote',
    'add',
    'origin',
    'git@github.com:Example/Widgets.git',
  );
  const worktree = {
    projectId: session.projectId,
    worktreeId: session.worktreeId,
  };

  const folder = await session.send({
    method: 'GET',
    path: `/api${openTarget({ path: `${session.repository}/src` })}`,
  });
  expect([folder.status, folder.body]).toEqual([200, worktree]);
  expect(
    await askServerOwner(
      session.dataDirectory,
      'GET',
      openTarget({
        pullRequest: 'https://github.com/example/widgets/pull/42/files',
      }),
    ),
  ).toEqual({ ...worktree, pullRequest: 42 });

  const unknown = await session.send({
    method: 'GET',
    path: `/api${openTarget({ pullRequest: 'https://github.com/example/other/pull/1' })}`,
  });
  expect([unknown.status, unknown.body]).toEqual([
    404,
    apiError(
      404,
      'Not Found',
      'No Porcelain project is a clone of github.com/example/other. Add a clone in Porcelain with Open Project, then try again.',
    ),
  ]);
});
