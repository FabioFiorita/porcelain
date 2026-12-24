import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect } from 'vite-plus/test';
import {
  apiError,
  invalidRequest,
  unknownOid,
  unknownWorktreeId,
  worktreeNotFound,
} from '../kit/answers.ts';
import {
  expectation,
  fingerprintOf,
  head,
  settledReceipt,
} from '../kit/reads.ts';
import { gitPath, read, receiptPath, worktreePath } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import {
  list,
  record,
  type HttpRequest,
  type Session,
} from '../kit/session.ts';

function run(
  session: Session,
  body: unknown,
  worktreeId = session.worktreeId,
): HttpRequest {
  return {
    method: 'POST',
    path: gitPath(session, '/actions', { worktreeId }),
    body,
  };
}

function fetchInput(session: Session) {
  return {
    action: 'fetch' as const,
    remoteName: 'origin',
    sourceRef: `refs/heads/${session.fixture.branch}`,
  };
}

async function action(
  session: Session,
  input: Record<string, unknown>,
  expected: Record<string, unknown> = {},
) {
  return {
    requestId: randomUUID(),
    input,
    expected: { ...(await expectation(session)), ...expected },
  };
}

async function readmeExpected(session: Session) {
  const path = session.fixture.readme.path;
  return { files: [{ path, fingerprint: await fingerprintOf(session, path) }] };
}

async function upstreamRemote(session: Session) {
  const remote = `${session.projectHome}/remote.git`;
  const branch = session.fixture.branch;
  await session.git('init', '--bare', '-b', branch, remote);
  await session.git('remote', 'add', 'origin', remote);
  await session.git('push', '--set-upstream', 'origin', branch);
  return (await session.git('rev-parse', `origin/${branch}`)).trim();
}

test('repeating a request id returns its settled receipt, and reusing it for a different action is a conflict', async ({
  session,
}) => {
  const path = 'note.txt';
  await session.writeFile(path, 'A note\n');
  const requestId = randomUUID();
  const body = {
    requestId,
    input: { action: 'commit', message: 'Keep a note', paths: [path] },
    expected: {
      ...(await expectation(session)),
      files: [{ path, fingerprint: await fingerprintOf(session, path) }],
    },
  };
  await session.read(run(session, body), 202);
  await settledReceipt(session, requestId);

  const replay = await session.send(run(session, body));
  const different = await session.send(
    run(session, {
      ...body,
      input: { ...body.input, message: 'A different note' },
    }),
  );

  expect(replay.status).toBe(200);
  expect(replay.body).toMatchObject({ requestId, state: 'succeeded' });
  expect(different.status).toBe(409);
  expect(different.body).toStrictEqual(
    apiError(409, 'Conflict', 'Git action request does not match its receipt'),
  );
});

test('committing the sample change is accepted running and settles with the new head and no changes left', async ({
  session,
}) => {
  const body = await action(
    session,
    {
      action: 'commit',
      message: 'Describe the change',
      paths: [session.fixture.readme.path],
    },
    await readmeExpected(session),
  );

  const response = await session.send(run(session, body));

  expect(response.status).toBe(202);
  expect(response.body).toMatchObject({
    requestId: body.requestId,
    action: 'commit',
    state: 'running',
  });
  const settled = await settledReceipt(session, body.requestId);
  expect(settled.receipt.state).toBe('succeeded');
  expect(record(settled.receipt.result).headOid).toBe(await head(session));
  expect(await session.git('log', '-1', '--format=%B')).toBe(
    'Describe the change\n',
  );
  expect(
    (
      await read(session, {
        method: 'GET',
        path: worktreePath(session, '/changes'),
      })
    ).changes,
  ).toStrictEqual([]);
});

test('amending the last commit replaces the head with the new message instead of adding to it', async ({
  session,
}) => {
  const parent = (await session.git('rev-parse', 'HEAD~1')).trim();
  const body = await action(
    session,
    { action: 'amend', message: 'Describe the change well', paths: [] },
    { files: [] },
  );

  const response = await session.send(run(session, body));

  expect(response.status).toBe(202);
  expect(response.body).toMatchObject({
    requestId: body.requestId,
    action: 'amend',
    state: 'running',
  });
  const settled = await settledReceipt(session, body.requestId);
  const amended = await head(session);
  expect(settled.receipt).toMatchObject({
    state: 'succeeded',
    result: { headOid: amended },
  });
  expect((await session.git('rev-parse', 'HEAD~1')).trim()).toBe(parent);
  expect(await session.git('log', '-1', '--format=%B')).toBe(
    'Describe the change well\n',
  );
});

test('stashing a change settles with the retained stash and no changes left', async ({
  session,
}) => {
  await session.writeFile(session.fixture.readme.path, 'Parked\n');
  const body = await action(
    session,
    {
      action: 'stash-create',
      message: 'Parked',
      includeUntracked: false,
    },
    await readmeExpected(session),
  );

  const response = await session.send(run(session, body));

  expect(response.status).toBe(202);
  expect(response.body).toMatchObject({
    requestId: body.requestId,
    action: 'stash-create',
    state: 'running',
  });
  const settled = await settledReceipt(session, body.requestId);
  expect(settled.receipt).toMatchObject({
    state: 'succeeded',
    result: {
      stashOid: (await session.git('rev-parse', 'stash@{0}')).trim(),
      stashRetained: true,
    },
  });
  expect(
    (
      await read(session, {
        method: 'GET',
        path: worktreePath(session, '/changes'),
      })
    ).changes,
  ).toStrictEqual([]);
});

test('restoring a stash that no longer applies cleanly settles conflicted and keeps the stash', async ({
  session,
}) => {
  const path = session.fixture.readme.path;
  await session.writeFile(path, 'Committed meanwhile\n');
  await session.git('commit', '-am', 'Meanwhile');
  const stashOid = (await session.git('rev-parse', 'stash@{0}')).trim();
  const body = await action(
    session,
    { action: 'stash-pop', stashOid, restoreIndex: false },
    { files: [] },
  );

  const response = await session.send(run(session, body));

  expect(response.status).toBe(202);
  expect(response.body).toMatchObject({
    requestId: body.requestId,
    action: 'stash-pop',
    state: 'running',
  });
  const settled = await settledReceipt(session, body.requestId);
  expect(settled.receipt).toMatchObject({
    state: 'conflicted',
    result: { stashOid, stashRetained: true },
  });
  expect((await session.git('rev-parse', 'stash@{0}')).trim()).toBe(stashOid);
  await session.git('reset', '--hard', 'HEAD');
  await session.git('stash', 'drop');
});

test('discarding a change puts the file back as committed', async ({
  session,
}) => {
  await session.writeFile(session.fixture.readme.path, 'To discard\n');
  const body = await action(
    session,
    { action: 'discard', path: session.fixture.readme.path },
    await readmeExpected(session),
  );

  const response = await session.send(run(session, body));

  expect(response.status).toBe(202);
  expect(response.body).toMatchObject({
    requestId: body.requestId,
    action: 'discard',
    state: 'running',
  });
  const settled = await settledReceipt(session, body.requestId);
  expect(settled.receipt.state).toBe('succeeded');
  expect(await session.readFile(session.fixture.readme.path)).toBe(
    await session.git('show', `HEAD:${session.fixture.readme.path}`),
  );
});

test('discarding a file that changed since it was looked at is rejected and keeps the newer content', async ({
  session,
}) => {
  const path = session.fixture.readme.path;
  await session.writeFile(path, 'Looked at\n');
  const expected = await readmeExpected(session);
  await session.writeFile(path, 'Changed after looking\n');
  const body = await action(session, { action: 'discard', path }, expected);

  const response = await session.send(run(session, body));

  expect(response.status).toBe(202);
  expect(response.body).toMatchObject({
    requestId: body.requestId,
    action: 'discard',
    state: 'running',
  });
  const settled = await settledReceipt(session, body.requestId);
  expect(settled.receipt).toMatchObject({
    state: 'rejected',
    reason: 'CHANGED_SINCE_LOOKED',
  });
  expect(await session.readFile(session.fixture.readme.path)).toBe(
    'Changed after looking\n',
  );
  await session.git('checkout', '--', session.fixture.readme.path);
});

test('an action against a worktree that no longer matches is rejected without touching it, and replaying it is a conflict with its receipt', async ({
  session,
}) => {
  const before = await head(session);
  const body = await action(session, fetchInput(session), {
    headOid: unknownOid,
    upstreamOid: unknownOid,
  });

  const response = await session.send(run(session, body));

  expect(response.status).toBe(202);
  expect(response.body).toMatchObject({
    requestId: body.requestId,
    state: 'running',
  });
  const settled = await settledReceipt(session, body.requestId);
  expect(settled.status).toBe(200);
  expect(settled.receipt).toMatchObject({
    state: 'rejected',
    reason: 'CHANGED_SINCE_LOOKED',
  });
  expect(await head(session)).toBe(before);
  const replay = await session.send(run(session, body));
  expect(replay.status).toBe(409);
  expect(replay.body).toMatchObject({
    requestId: body.requestId,
    state: 'rejected',
  });
});

test('a push after the upstream moved is rejected, while a fetch and a pull go ahead', async ({
  session,
}) => {
  const upstream = await upstreamRemote(session);
  const source = `refs/heads/${session.fixture.branch}`;
  const stale = { upstreamOid: unknownOid };
  const remote = { remoteName: 'origin' };
  const settle = async (intent: Parameters<typeof action>[1]) => {
    const body = await action(session, intent, stale);
    expect((await session.send(run(session, body))).status).toBe(202);
    return (await settledReceipt(session, body.requestId)).receipt;
  };

  expect(
    await settle({
      action: 'push',
      ...remote,
      destinationRef: source,
      allowCreate: false,
    }),
  ).toMatchObject({ state: 'rejected', reason: 'CHANGED_SINCE_LOOKED' });
  expect(
    (await session.git('rev-parse', `origin/${session.fixture.branch}`)).trim(),
  ).toBe(upstream);
  expect(
    await settle({ action: 'fetch', ...remote, sourceRef: source }),
  ).toMatchObject({ state: 'no-change' });
  expect(
    await settle({ action: 'pull', ...remote, sourceRef: source }),
  ).toMatchObject({ state: 'no-change' });
});

async function readBranch(session: Session) {
  return record(
    (await read(session, { method: 'GET', path: gitPath(session, '/status') }))
      .branch,
  );
}

async function push(
  session: Session,
  input: { remoteName: unknown; destinationRef: unknown; allowCreate: boolean },
) {
  const shown = await readBranch(session);
  const body = await action(
    session,
    { action: 'push', ...input },
    { branch: shown.name, upstreamOid: shown.upstreamOid ?? null },
  );
  expect((await session.send(run(session, body))).status).toBe(202);
  return (await settledReceipt(session, body.requestId)).receipt;
}

async function pushAsShown(session: Session) {
  const shown = await readBranch(session);
  const { remoteName, destinationRef } = record(shown.pushTarget);
  const pushesToUpstream =
    Boolean(shown.upstream) &&
    remoteName === shown.remoteName &&
    destinationRef === shown.sourceRef;
  return push(session, {
    remoteName,
    destinationRef,
    allowCreate: !pushesToUpstream,
  });
}

async function emptyRemote(session: Session, name: string) {
  const remote = `${session.projectHome}/${name}.git`;
  await session.git('init', '--bare', remote);
  if ((await session.git('remote')).includes('origin'))
    await session.git('remote', 'remove', 'origin');
  await session.git('remote', 'add', 'origin', remote);
}

async function commitNote(session: Session, text: string) {
  await session.writeFile('note.txt', text);
  await session.git('add', 'note.txt');
  await session.git('commit', '-m', text);
}

const linkOf = async (session: Session, branch = session.fixture.branch) =>
  (
    await session.git(
      'for-each-ref',
      '--format=%(upstream:short)',
      `refs/heads/${branch}`,
    )
  ).trim();

const onRemote = (session: Session, remote: string, ...args: string[]) =>
  execFileSync('git', ['-C', `${session.projectHome}/${remote}.git`, ...args], {
    encoding: 'utf8',
  }).trim();

const pushAt = (session: Session, date: string, refspec: string) =>
  execFileSync('git', ['-C', session.repository, 'push', 'origin', refspec], {
    env: { ...process.env, GIT_COMMITTER_DATE: date },
    stdio: 'pipe',
  });

const tipOf = (session: Session, remote: string, branch: string) =>
  onRemote(
    session,
    remote,
    'for-each-ref',
    '--format=%(objectname)',
    `refs/heads/${branch}`,
  );

async function branchFromRemoteMain(session: Session, name: string) {
  await emptyRemote(session, name);
  await session.git('push', 'origin', 'HEAD:refs/heads/main');
  await session.git('switch', '-c', name, 'origin/main');
  await commitNote(session, `Only on ${name}`);
  const main = tipOf(session, name, 'main');
  return {
    main,
    [Symbol.asyncDispose]: async () => {
      await session.git('switch', session.fixture.branch);
      await session.git('branch', '-D', name);
    },
  };
}

test('a new branch pushes twice, and the first push links it so Pull works', async ({
  session,
}) => {
  await emptyRemote(session, 'twice');
  const branch = session.fixture.branch;
  expect(await pushAsShown(session)).toMatchObject({ state: 'succeeded' });
  expect(await linkOf(session)).toBe(`origin/${branch}`);
  await commitNote(session, 'Second');
  expect(await pushAsShown(session)).toMatchObject({ state: 'succeeded' });
  expect((await session.git('rev-parse', `origin/${branch}`)).trim()).toBe(
    await head(session),
  );
});

test('a branch pushed without a link is linked by its next push, even with nothing new', async ({
  session,
}) => {
  await emptyRemote(session, 'unlinked');
  const branch = session.fixture.branch;
  pushAt(session, '2037-01-01T00:00:00Z', branch);
  expect(await linkOf(session)).toBe('');
  expect(await pushAsShown(session)).toMatchObject({ state: 'no-change' });
  expect(await linkOf(session)).toBe(`origin/${branch}`);
});

test('a developer who turned linking off keeps an unlinked branch that still pushes', async ({
  session,
}) => {
  await emptyRemote(session, 'turned-off');
  await session.git('config', 'push.autoSetupRemote', 'false');
  expect(await pushAsShown(session)).toMatchObject({ state: 'succeeded' });
  await commitNote(session, 'Second without a link');
  expect(await pushAsShown(session)).toMatchObject({ state: 'succeeded' });
  expect(await linkOf(session)).toBe('');
  await session.git('config', '--unset', 'push.autoSetupRemote');
});

test('an unlinked branch that fell behind is refused by name and linked, so Pull can follow', async ({
  session,
}) => {
  await emptyRemote(session, 'behind');
  const branch = session.fixture.branch;
  const first = await head(session);
  await commitNote(session, 'From a colleague');
  pushAt(session, '2037-01-01T00:00:00Z', branch);
  await session.git('reset', '--hard', first);
  await session.git('update-ref', `refs/remotes/origin/${branch}`, first);
  await commitNote(session, 'Mine');
  expect(await pushAsShown(session)).toMatchObject({
    state: 'rejected',
    reason: 'NON_FAST_FORWARD',
    message: 'This branch is behind its remote. Pull before pushing.',
  });
  expect(await linkOf(session)).toBe(`origin/${branch}`);
});

test('a branch deleted on the remote still reads, and a push creates it again', async ({
  session,
}) => {
  await emptyRemote(session, 'deleted');
  const branch = session.fixture.branch;
  await pushAsShown(session);
  await session.git('push', 'origin', '--delete', branch);
  expect(
    await read(session, { method: 'GET', path: gitPath(session, '/status') }),
  ).toMatchObject({ branch: { name: branch, upstream: null } });
  expect(await pushAsShown(session)).toMatchObject({ state: 'succeeded' });
  expect(await linkOf(session)).toBe(`origin/${branch}`);
});

test('a branch made from the remote main pushes to its own name, leaves main alone and follows its own copy from then on', async ({
  session,
}) => {
  await using made = await branchFromRemoteMain(session, 'own-name');
  expect(await linkOf(session, 'own-name')).toBe('origin/main');
  expect(await pushAsShown(session)).toMatchObject({ state: 'succeeded' });
  expect(tipOf(session, 'own-name', 'main')).toBe(made.main);
  const mine = (await session.git('rev-parse', 'HEAD')).trim();
  expect(tipOf(session, 'own-name', 'own-name')).toBe(mine);
  expect(await readBranch(session)).toMatchObject({
    upstream: 'origin/own-name',
    sourceRef: 'refs/heads/own-name',
    ahead: 0,
  });
});

test('a request that would push a branch over one with another name is refused unless Git was asked for it', async ({
  session,
}) => {
  await using made = await branchFromRemoteMain(session, 'asked');
  const overMain = {
    remoteName: 'origin',
    destinationRef: 'refs/heads/main',
    allowCreate: false,
  };
  expect(await push(session, overMain)).toMatchObject({
    state: 'rejected',
    reason: 'CHANGED_SINCE_LOOKED',
    message:
      'Porcelain pushes `asked` to `origin/asked`, not to `origin/main`. Reload or update Porcelain, then push again.',
  });
  expect(tipOf(session, 'asked', 'main')).toBe(made.main);

  await session.git('config', 'push.default', 'upstream');
  expect((await readBranch(session)).pushTarget).toMatchObject({
    remoteName: 'origin',
    destinationRef: 'refs/heads/main',
  });
  expect(await push(session, overMain)).toMatchObject({ state: 'succeeded' });
  await session.git('config', '--unset', 'push.default');
  expect(tipOf(session, 'asked', 'main')).toBe(
    (await session.git('rev-parse', 'HEAD')).trim(),
  );
  expect(tipOf(session, 'asked', 'asked')).toBe('');
});

test('a branch whose name is taken on the remote by other commits is refused, and neither side moves', async ({
  session,
}) => {
  await using made = await branchFromRemoteMain(session, 'taken');
  const mine = (await session.git('rev-parse', 'HEAD')).trim();
  await session.git('reset', '--hard', 'origin/main');
  await commitNote(session, 'Somebody else took the name');
  const theirs = (await session.git('rev-parse', 'HEAD')).trim();
  await session.git('push', 'origin', 'HEAD:refs/heads/taken');
  await session.git('reset', '--hard', mine);
  expect(await pushAsShown(session)).toMatchObject({
    state: 'rejected',
    reason: 'NON_FAST_FORWARD',
    message:
      '`origin/taken` has commits this branch does not have. Run `git pull --no-rebase origin taken` in a terminal to bring them in, or rename this branch. Then push again.',
  });
  expect(tipOf(session, 'taken', 'taken')).toBe(theirs);
  expect(tipOf(session, 'taken', 'main')).toBe(made.main);
  expect(await linkOf(session, 'taken')).toBe('origin/main');

  await session.git('update-ref', 'refs/remotes/origin/taken', made.main);
  expect(await pushAsShown(session)).toMatchObject({
    state: 'rejected',
    reason: 'NON_FAST_FORWARD',
  });
  expect(await linkOf(session, 'taken')).toBe('origin/main');
});

test('a remote branch this branch was never pushed to is left where it is, and the link stays', async ({
  session,
}) => {
  await using made = await branchFromRemoteMain(session, 'production');
  const refused = {
    state: 'rejected',
    reason: 'GIT_REJECTED',
    message:
      '`origin/production` already exists, and nothing here shows that this branch was pushed to it. If it is the right one, run `git push -u origin production` in a terminal. If not, rename this branch.',
  };
  onRemote(session, 'production', 'branch', 'production', 'main');
  expect(await pushAsShown(session)).toMatchObject(refused);
  pushAt(session, '2020-01-01T00:00:00Z', 'origin/main:refs/heads/production');
  expect(tipOf(session, 'production', 'production')).toBe(
    (await session.git('rev-parse', 'origin/production')).trim(),
  );
  await session.git('branch', '--unset-upstream');
  expect(await pushAsShown(session)).toMatchObject(refused);
  expect(tipOf(session, 'production', 'production')).toBe(made.main);
  expect(await linkOf(session, 'production')).toBe('');
});

test('a clone that fetches only main keeps following main and pushes its branch again', async ({
  session,
}) => {
  await using _ = await branchFromRemoteMain(session, 'narrow');
  await session.git(
    'config',
    'remote.origin.fetch',
    '+refs/heads/main:refs/remotes/origin/main',
  );
  expect(await pushAsShown(session)).toMatchObject({ state: 'succeeded' });
  expect(await linkOf(session, 'narrow')).toBe('origin/main');
  await session.git('switch', '-c', 'aside', 'origin/main');
  await session.git('commit', '--allow-empty', '-m', 'Beside narrow');
  await session.git('switch', 'narrow');
  await session.git('merge', '--no-edit', 'aside');
  await session.git('branch', '-D', 'aside');
  expect(await pushAsShown(session)).toMatchObject({ state: 'succeeded' });
  await commitNote(session, 'Second on narrow');
  expect(await pushAsShown(session)).toMatchObject({ state: 'succeeded' });
  expect(tipOf(session, 'narrow', 'narrow')).toBe(
    (await session.git('rev-parse', 'HEAD')).trim(),
  );
});

test('a developer who pushes to a remote of their own keeps following main, and nothing is left to push', async ({
  session,
}) => {
  await using made = await branchFromRemoteMain(session, 'triangle');
  const fork = `${session.projectHome}/fork.git`;
  await session.git('init', '--bare', fork);
  await session.git('remote', 'add', 'fork', fork);
  await session.git('config', 'remote.pushDefault', 'fork');
  expect(
    await push(session, {
      remoteName: 'origin',
      destinationRef: 'refs/heads/triangle',
      allowCreate: true,
    }),
  ).toMatchObject({ state: 'rejected', reason: 'CHANGED_SINCE_LOOKED' });
  expect(tipOf(session, 'triangle', 'triangle')).toBe('');
  expect(await pushAsShown(session)).toMatchObject({ state: 'succeeded' });
  expect(tipOf(session, 'fork', 'triangle')).toBe(
    (await session.git('rev-parse', 'HEAD')).trim(),
  );
  expect(tipOf(session, 'triangle', 'main')).toBe(made.main);
  expect(await readBranch(session)).toMatchObject({
    upstream: 'origin/main',
    ahead: 1,
    pushTarget: { remoteName: 'fork', ahead: 0 },
  });
  await session.git('config', '--unset', 'remote.pushDefault');
});

test('a developer who asked Git to push by name keeps following main', async ({
  session,
}) => {
  await using made = await branchFromRemoteMain(session, 'by-name');
  await session.git('config', 'push.default', 'current');
  expect(await pushAsShown(session)).toMatchObject({ state: 'succeeded' });
  expect(await linkOf(session, 'by-name')).toBe('origin/main');
  expect(tipOf(session, 'by-name', 'main')).toBe(made.main);
  await session.git('config', '--unset', 'push.default');
});

test('pushing to a remote whose URL Porcelain cannot use is rejected as unsupported', async ({
  session,
}) => {
  await session.git('remote', 'add', 'daemon', 'git://127.0.0.1:9/remote.git');
  await session.git('config', 'remote.pushDefault', 'daemon');
  const body = await action(
    session,
    {
      action: 'push',
      remoteName: 'daemon',
      destinationRef: `refs/heads/${session.fixture.branch}`,
      allowCreate: true,
    },
    { upstreamOid: null },
  );

  const response = await session.send(run(session, body));

  expect(response.status).toBe(202);
  expect(response.body).toMatchObject({
    requestId: body.requestId,
    action: 'push',
    state: 'running',
  });
  expect((await settledReceipt(session, body.requestId)).receipt).toMatchObject(
    {
      state: 'rejected',
      reason: 'UNSUPPORTED_CONFIGURATION',
      message:
        'The remote URL is not one Porcelain can use. It supports a local path, SSH, and HTTPS without a user name, password or query in the URL. Change it with `git remote set-url`, or run this action from a terminal.',
    },
  );
  await session.git('config', '--unset', 'remote.pushDefault');
});

test('running an action in a worktree that is not registered is not found and keeps no receipt', async ({
  session,
}) => {
  const body = await action(session, fetchInput(session));

  const response = await session.send(run(session, body, unknownWorktreeId));

  expect(response.status).toBe(404);
  expect(response.body).toStrictEqual(worktreeNotFound);
  const receipt = await session.send({
    method: 'GET',
    path: receiptPath(session, body.requestId),
  });
  expect(receipt.status).toBe(404);
});

test('running an action with invalid input is refused and changes no branch', async ({
  session,
}) => {
  const expected = await expectation(session);
  const requests = [
    run(session, {
      requestId: randomUUID(),
      input: { action: 'stage', paths: [session.fixture.readme.path] },
      expected,
    }),
    run(session, {
      requestId: 'not-a-uuid',
      input: fetchInput(session),
      expected,
    }),
    run(session, {
      requestId: randomUUID(),
      input: { action: 'commit', message: '   ', paths: [] },
      expected,
    }),
    run(session, { requestId: randomUUID(), input: fetchInput(session) }),
    run(session, {
      requestId: randomUUID(),
      input: {
        action: 'fetch',
        remoteName: 'origin',
        sourceRef: `refs/heads/${session.fixture.branch}`,
      },
      expected,
    }),
  ];

  const responses = [];
  for (const request of requests) responses.push(await session.send(request));

  expect(responses.map((response) => response.status)).toStrictEqual([
    400, 400, 400, 400, 400,
  ]);
  expect(responses.map((response) => response.body)).toStrictEqual([
    invalidRequest,
    invalidRequest,
    invalidRequest,
    invalidRequest,
    invalidRequest,
  ]);
  expect(
    list(
      (await session.git('branch', '--format=%(refname:short)'))
        .trim()
        .split('\n'),
    ),
  ).toStrictEqual([session.fixture.branch]);
});
