import { randomUUID } from 'node:crypto';
import { chmod } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from 'vite-plus/test';
import {
  changes,
  expectation,
  fingerprintOf,
  head,
  receiptOf,
  settledReceipt,
  type Changes,
} from '../kit/reads.ts';
import { gitPath, worktreePath } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import type { Session } from '../kit/session.ts';

const REACHED = '.git/hook-reached';
const RELEASE = '.git/hook-release';

async function holdCommitAt(
  session: Session,
  name: 'pre-commit' | 'post-commit',
) {
  const hook = `.git/hooks/${name}`;
  await session.fifo(REACHED);
  await session.fifo(RELEASE);
  await session.writeFile(
    hook,
    `#!/bin/sh\necho reached > ${REACHED}\nread -r _ < ${RELEASE}\n`,
  );
  await chmod(join(session.repository, hook), 0o755);
  return {
    reached: () => session.readFile(REACHED),
    release: async () => {
      await session.writeFile(RELEASE, 'go\n');
      await session.remove(hook);
      await session.remove(REACHED);
      await session.remove(RELEASE);
    },
  };
}

async function commitReadme(session: Session, message: string) {
  const path = session.fixture.readme.path;
  const requestId = randomUUID();
  await session.read(
    {
      method: 'POST',
      path: gitPath(session, '/actions'),
      body: {
        requestId,
        input: { action: 'commit', message, paths: [path] },
        expected: {
          ...(await expectation(session)),
          files: [{ path, fingerprint: await fingerprintOf(session, path) }],
        },
      },
    },
    202,
  );
  return requestId;
}

const paths = async (session: Session) =>
  (await changes(session)).changes.map((change) => change.path);

test('while a commit waits on its hook, the change list still reads and another file still saves', async ({
  session,
}) => {
  await session.writeFile(session.fixture.readme.path, 'Held by a hook\n');
  const hook = await holdCommitAt(session, 'pre-commit');
  const requestId = await commitReadme(session, 'Wait for the hook');
  await hook.reached();

  const listed = await paths(session);
  const created = await session.send({
    method: 'POST',
    path: worktreePath(session, '/files'),
    body: { kind: 'create', path: 'meanwhile.txt', entryKind: 'file' },
  });
  const waiting = await receiptOf(session, requestId);
  await hook.release();
  const settled = await settledReceipt(session, requestId);

  expect(listed).toStrictEqual([session.fixture.readme.path]);
  expect(created.status).toBe(200);
  expect(waiting.state).toBe('running');
  expect(settled.receipt.state).toBe('succeeded');
  expect(await paths(session)).toStrictEqual(['meanwhile.txt']);
  await session.remove('meanwhile.txt');
});

test('a read that straddles the moment of the commit is refused or whole, and the next one shows the commit', async ({
  session,
}) => {
  const path = session.fixture.readme.path;
  await session.writeFile(path, 'Read across the commit\n');
  const before = await changes(session);
  const parent = await head(session);
  const hook = await holdCommitAt(session, 'post-commit');
  const requestId = await commitReadme(session, 'Move the head');
  await hook.reached();

  const during = await changes(session);
  const diff = await session.send({
    method: 'POST',
    path: worktreePath(session, '/changes/diffs'),
    body: {
      expectedStatusToken: before.statusToken,
      expectedFiles: before.changes,
      selections: [{ scope: 'unstaged', oldPath: path, newPath: path }],
    },
  });
  await hook.release();
  const settled = await settledReceipt(session, requestId);

  const committed = await head(session);
  expect(committed).not.toBe(parent);
  expect(during.headOid).toBe(committed);
  expect(diff.status).toBe(409);
  expect(settled.receipt).toMatchObject({
    state: 'succeeded',
    result: { headOid: committed },
  });
  expect(await changes(session)).toMatchObject({
    headOid: committed,
    changes: [],
  });
});

test('reads running all through a commit never fail and never mix the two heads', async ({
  session,
}) => {
  const path = session.fixture.readme.path;
  await session.writeFile(path, 'Read all through the commit\n');
  const parent = await head(session);
  const requestId = await commitReadme(session, 'Commit under reads');
  const seen: Changes[] = [];
  let running = true;
  const reader = async () => {
    while (running) {
      seen.push(await changes(session));
    }
  };
  const readers = [reader(), reader(), reader()];
  const settled = await settledReceipt(session, requestId);
  running = false;
  await Promise.all(readers);

  const committed = await head(session);
  expect(settled.receipt.state).toBe('succeeded');
  for (const listing of seen)
    if (listing.headOid === parent)
      expect(listing.changes.map((change) => change.path)).toStrictEqual([
        path,
      ]);
    else expect(listing.headOid).toBe(committed);
  expect(await paths(session)).toStrictEqual([]);
});
