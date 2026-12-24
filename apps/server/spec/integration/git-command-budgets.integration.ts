import { expect, vi } from 'vite-plus/test';
import type { ServerHandle } from '../kit/isolated-server.ts';
import { changes, inventory, watching } from '../kit/reads.ts';
import { read, worktreePath } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import type { Session } from '../kit/session.ts';

vi.stubEnv('PORCELAIN_DEV_TIMING', 'production');

const GIT_COMMANDS = { open: 38, save: 37 };

function overBudget(commands: readonly string[], measured: number) {
  return `Ran ${commands.length} Git commands where ${measured} were measured. An extra read of the worktree adds three or more, and a large repository multiplies their cost.\n${commands.join('\n')}`;
}

async function gitCommandsOf(server: ServerHandle, work: () => Promise<void>) {
  const before = (await server.gitCommands()).length;
  await work();
  return (await server.gitCommands()).slice(before);
}

async function readReview(session: Session) {
  for (const path of [
    '/changes',
    '/git/status',
    '/reviewed',
    '/walkthrough',
    '/comments',
  ])
    await read(session, { method: 'GET', path: worktreePath(session, path) });
}

async function readReadmeDiff(session: Session) {
  const path = session.fixture.readme.path;
  const list = await changes(session);
  await read(session, {
    method: 'POST',
    path: worktreePath(session, '/changes/diffs'),
    body: {
      expectedStatusToken: list.statusToken,
      expectedFiles: list.changes
        .filter((entry) => entry.path === path)
        .map(({ fingerprint }) => ({ path, fingerprint })),
      selections: [{ scope: 'unstaged', oldPath: path, newPath: path }],
    },
  });
}

test('opening a review and saving one file stay within their Git command budgets', async ({
  server,
  session,
}) => {
  await inventory(session);
  const open = await gitCommandsOf(server, async () => {
    await inventory(session);
    await readReview(session);
    await readReadmeDiff(session);
  });
  expect(open.length, overBudget(open, 36)).toBeLessThanOrEqual(
    GIT_COMMANDS.open,
  );

  const connection = await watching(session);
  const save = await gitCommandsOf(server, async () => {
    await session.writeFile(session.fixture.readme.path, 'Saved outside\n');
    await connection.next(
      (notice) => notice.type === 'worktree' && notice.change === 'files',
    );
    await readReview(session);
    await readReadmeDiff(session);
  });
  expect(save.length, overBudget(save, 35)).toBeLessThanOrEqual(
    GIT_COMMANDS.save,
  );
});
