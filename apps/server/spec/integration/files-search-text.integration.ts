import { expect } from 'vite-plus/test';
import { worktreePath } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';

test('searching text answers the matching lines of files Git does not ignore', async ({
  session,
}) => {
  await session.writeFile('.gitignore', 'build.log\n');
  await session.writeFile('build.log', 'needle --flag\n');
  await session.writeFile('notes.txt', 'first\n  A Needle --FLAG: here\n');
  await session.writeFile(
    'many.txt',
    Array.from({ length: 30 }, () => 'repeated words\n').join(''),
  );
  const search = (text: string) =>
    session.send({
      method: 'GET',
      path: worktreePath(session, `/search?${new URLSearchParams({ text })}`),
    });

  expect((await search('needle --flag')).body).toStrictEqual({
    worktreeId: session.worktreeId,
    files: [
      {
        path: 'notes.txt',
        lines: [{ line: 2, text: 'A Needle --FLAG: here' }],
      },
    ],
    complete: true,
  });
  expect((await search('--open-files-in-pager=x')).body).toStrictEqual({
    worktreeId: session.worktreeId,
    files: [],
    complete: true,
  });
  const capped = await search('repeated');
  expect(capped.body).toMatchObject({
    files: [{ path: 'many.txt', lines: { length: 20 } }],
    complete: false,
  });
  expect((await search(' ')).status).toBe(400);
});
