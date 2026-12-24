import {
  scriptedWalkthroughs,
  seedStoredWalkthroughs,
  walkthroughDraft,
} from '../kit/walkthrough-fixture.ts';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  WalkthroughDraft,
  WalkthroughJob,
  WalkthroughRun,
} from '@porcelain/walkthroughs/models';
import { apiError } from '../kit/answers.ts';
import { handlerCoverage } from '../kit/route-coverage.ts';
import { expect } from 'vite-plus/test';
import { Schema } from 'effect';
import {
  readWalkthroughResponseSchema,
  walkthroughConversationsResponseSchema,
} from '@porcelain/contracts/walkthroughs';
import { test } from '../kit/server-test.ts';
import { read } from '../kit/requests.ts';
import { list, record, text } from '../kit/session.ts';

const WALKTHROUGH_ROUTES = [
  'GET /api/worktrees/:worktreeId/walkthrough',
  'GET /api/worktrees/:worktreeId/walkthrough/:runId/assets/:assetId',
  'GET /api/worktrees/:worktreeId/walkthrough/:runId/conversations',
  'POST /api/worktrees/:worktreeId/walkthrough',
  'POST /api/worktrees/:worktreeId/walkthrough/:runId/conversations/messages',
  'POST /api/worktrees/:worktreeId/walkthrough/:runId/conversations/messages/:messageId/retry',
  'PUT /api/worktrees/:worktreeId/walkthrough/:runId/opened',
  'PUT /api/worktrees/:worktreeId/walkthrough/:runId/steps/:step/decision',
].toSorted();

test('reads the latest attempt and reports when its pinned head is out of date', async ({
  session,
}) => {
  await session.git('branch', 'walkthrough-base');
  await session.writeFile('walkthrough.txt', 'A small committed change.\n');
  await session.git('add', 'walkthrough.txt');
  await session.git('commit', '-m', 'Add walkthrough fixture');
  const path = `/api/worktrees/${session.worktreeId}/walkthrough`;
  const first = await read(session, {
    method: 'POST',
    path,
    body: { base: 'refs/heads/walkthrough-base' },
  });
  const initial = Schema.decodeUnknownSync(readWalkthroughResponseSchema)(
    await read(session, { method: 'GET', path }),
  );
  expect(initial.freshness).toBe('current');
  expect(initial.walkthrough?.state.status).not.toBe('ready');
  expect(initial.attempt).toBeUndefined();
  expect(initial.walkthrough?.headOid).toBe(text(first.headOid));
  await session.writeFile('walkthrough.txt', 'The next committed change.\n');
  await session.git('add', 'walkthrough.txt');
  await session.git('commit', '-m', 'Advance the walkthrough head');
  const stale = Schema.decodeUnknownSync(readWalkthroughResponseSchema)(
    await read(session, { method: 'GET', path }),
  );
  expect(stale.freshness).toBe('changed');
  expect(stale.walkthrough?.id).toBe(text(first.id));
  expect(stale.walkthrough?.headOid).toBe(text(first.headOid));
  const updated = await read(session, {
    method: 'POST',
    path,
    body: { base: 'refs/heads/walkthrough-base' },
  });
  expect(text(updated.id)).not.toBe(text(first.id));
  await session.git('reset', '--hard', text(first.headOid));
  const returned = Schema.decodeUnknownSync(readWalkthroughResponseSchema)(
    await read(session, { method: 'GET', path }),
  );
  expect(returned.freshness).toBe('changed');
  expect(returned.walkthrough?.id).toBe(text(updated.id));
});

test('serves stored evidence bytes for a finished walkthrough and refuses assets outside the requested run', async ({
  session,
  server,
}) => {
  await session.writeFile('evidence-fixture.txt', 'First evidence state.\n');
  await session.git('add', 'README.md', 'evidence-fixture.txt');
  await session.git('commit', '-m', 'Prepare first evidence state');
  const firstHead = (await session.git('rev-parse', 'HEAD')).trim();
  await session.git('branch', 'walkthrough-evidence-base');
  await session.writeFile('evidence-fixture.txt', 'Second evidence state.\n');
  await session.git('add', 'evidence-fixture.txt');
  await session.git('commit', '-m', 'Prepare second evidence state');
  const secondHead = (await session.git('rev-parse', 'HEAD')).trim();
  const firstId = 'finished-evidence-one';
  const secondId = 'finished-evidence-two';
  const bytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWZkAAAAASUVORK5CYII=',
    'base64',
  );
  const run = {
    id: firstId,
    projectId: session.projectId,
    worktreeId: session.worktreeId,
    branch: session.fixture.branch.replace(/^refs\/heads\//, ''),
    baseOid: firstHead,
    baseRef: 'refs/heads/walkthrough-evidence-base',
    contentTreeOid: (
      await session.git('rev-parse', `${firstHead}^{tree}`)
    ).trim(),
    includesUncommitted: false,
    headOid: firstHead,
    writer: { provider: 'claude', model: 'fixture', effort: 'high' },
    createdAt: '2026-11-09T00:00:00.000Z',
    state: {
      status: 'ready',
      writtenAt: '2026-11-09T00:00:00.000Z',
      durationMs: 1,
      content: {
        version: 2,
        title: 'Earlier evidence fixture',
        summary: 'A completed walkthrough.',
        facts: [],
        stops: [],
      },
    },
  } satisfies WalkthroughRun;
  const job: WalkthroughJob = {
    run,
    worktreePath: session.repository,
    patch: '',
    files: [],
  };
  const other: WalkthroughJob = {
    ...job,
    run: {
      ...run,
      id: secondId,
      headOid: secondHead,
      contentTreeOid: (
        await session.git('rev-parse', `${secondHead}^{tree}`)
      ).trim(),
      state: {
        ...run.state,
        content: { ...run.state.content, title: 'Finished evidence fixture' },
      },
    },
  };
  const directory = join(session.projectHome, session.fixture.folders.state);
  seedStoredWalkthroughs(directory, {
    jobs: [job, other],
    assets: [
      {
        runId: firstId,
        id: 'first-image',
        mediaType: 'image/png',
        caption: 'Existing screenshot',
        bytes,
      },
    ],
  });
  const readState = async () =>
    Schema.decodeUnknownSync(readWalkthroughResponseSchema)(
      await read(session, {
        method: 'GET',
        path: `/api/worktrees/${session.worktreeId}/walkthrough`,
      }),
    );
  const attempt: WalkthroughJob = {
    ...other,
    run: { ...other.run, id: 'new-attempt', state: { status: 'queued' } },
  };
  const title = (body: Record<string, unknown>) =>
    record(list(record(list(body.projects)[0]).worktrees)[0]).walkthroughTitle;
  for (const state of [
    { status: 'queued' },
    { status: 'running' },
    { status: 'failed', failure: { kind: 'other', message: 'Writer failed' } },
  ] as const) {
    seedStoredWalkthroughs(directory, {
      jobs: [{ ...attempt, run: { ...attempt.run, state } }],
    });
    const retained = await readState();
    expect(retained.walkthrough?.id).toBe(secondId);
    expect(retained.attempt?.state).toEqual(state);
    expect(retained.freshness).toBe('current');
    expect(
      title(await read(session, { method: 'GET', path: '/api/inventory' })),
    ).toBe('Finished evidence fixture');
  }
  await session.git('commit', '--allow-empty', '-m', 'Advance during update');
  expect((await readState()).freshness).toBe('current');
  await session.git('reset', '--hard', secondHead);
  await session.git('switch', '-c', 'no-walkthrough');
  expect((await readState()).walkthrough).toBeUndefined();
  await session.git('switch', session.fixture.branch);
  await read(session, { method: 'POST', path: '/api/inventory/refresh' });
  seedStoredWalkthroughs(directory, { removeRuns: ['new-attempt'] });
  const path = `/api/worktrees/${session.worktreeId}/walkthrough`;
  const accepted = await read(session, {
    method: 'POST',
    path,
    body: { base: 'refs/heads/walkthrough-evidence-base', writer: run.writer },
  });
  expect(accepted.id).toBe(secondId);
  const finished = Schema.decodeUnknownSync(readWalkthroughResponseSchema)(
    await read(session, { method: 'GET', path }),
  );
  expect(finished.walkthrough?.state.status).toBe('ready');
  expect(finished.walkthrough?.id).toBe(secondId);
  const response = await fetch(
    `${session.address}${path}/${firstId}/assets/first-image`,
    {
      headers: {
        authorization: `Bearer ${server.credential}`,
        origin: session.address,
      },
    },
  );
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toBe('image/png');
  expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
  const elsewhere = await session.send({
    method: 'GET',
    path: `${path}/${secondId}/assets/first-image`,
  });
  expect(elsewhere.status).toBe(404);
  expect(elsewhere.headers['content-type']).toContain('application/json');
  expect(elsewhere.body).toEqual(
    apiError(404, 'Not Found', 'Walkthrough evidence asset not found'),
  );
  const missing = await session.send({
    method: 'GET',
    path: `${path}/${firstId}/assets/missing-image`,
  });
  expect(missing.status).toBe(404);
  expect(missing.body).toEqual(
    apiError(404, 'Not Found', 'Walkthrough evidence asset not found'),
  );
  await session.git('commit', '--allow-empty', '-m', 'Advance same branch');
  expect(
    title(await read(session, { method: 'GET', path: '/api/inventory' })),
  ).toBe('Finished evidence fixture');
  await session.git('switch', '-c', 'another-topic');
  expect(
    title(
      await read(session, { method: 'POST', path: '/api/inventory/refresh' }),
    ),
  ).toBeUndefined();
  const registered = server.routes.filter(
    (route) =>
      route.includes('/walkthrough') &&
      !route.includes('/conversations') &&
      !route.includes('/steps/') &&
      !route.endsWith('/opened') &&
      !route.includes('/walkthrough-settings'),
  );
  const requested = await server.requestedRoutes();
  expect(() => handlerCoverage([{ registered, requested }])).not.toThrow();
});

test('answers a walkthrough comment, keeps it after a refresh and across runs, and keeps each branch to its own conversations', async ({
  session,
  server,
}) => {
  const agentFails = join(session.projectHome, 'agent-fails');
  const writer = await scriptedWalkthroughs(session, server.manifestPath, {
    answer: 'It keeps the retry local.',
    failurePath: agentFails,
    postsPath: join(session.projectHome, 'gh-comment-calls'),
    argumentsPath: join(session.projectHome, 'answer-writer-args'),
  });
  await session.git(
    'remote',
    'add',
    'origin',
    'https://github.com/FabioFiorita/porcelain.git',
  );
  await session.git('branch', 'conversation-fixture-base');
  await mkdir(join(session.repository, 'src'));
  await session.writeFile('src/kept.ts', 'export const kept = true;\n');
  await session.writeFile('src/removed.ts', 'export const removed = true;\n');
  await session.git('add', 'src/kept.ts', 'src/removed.ts');
  await session.writeFile('conversation-base.txt', 'Conversation base.\n');
  await session.git('add', 'conversation-base.txt');
  await session.git('commit', '-m', 'Prepare conversation fixture');
  let displayedRunId = '';
  const worktreeRoot = (runId = displayedRunId) =>
    `/api/worktrees/${session.worktreeId}/walkthrough/${runId}/conversations`;
  const stop = (title: string, path: string) => ({
    title,
    files: [{ note: 'Owns the behavior', paths: [path] }],
  });
  const currentBranch = (await session.git('branch', '--show-current')).trim();
  const write = async (
    stops: Parameters<typeof walkthroughDraft>[1],
    pullRequestNumber?: number,
  ) =>
    (
      await writer.write(walkthroughDraft('Conversation fixture', stops), {
        base: 'refs/heads/conversation-fixture-base',
        ...(pullRequestNumber !== undefined && { pullRequestNumber }),
      })
    ).id;
  const firstRunId = await write([
    stop('Kept step', 'src/kept.ts'),
    stop('Removed step', 'src/removed.ts'),
  ]);
  displayedRunId = firstRunId;
  const conversations = async () =>
    Schema.decodeUnknownSync(walkthroughConversationsResponseSchema)(
      await read(session, { method: 'GET', path: worktreeRoot() }),
    );
  const agentState = async (id: string) => {
    const view = await conversations();
    for (const conversation of view.conversations)
      for (const message of conversation.messages)
        if (message.author === 'agent' && message.replyTo === id)
          return message.state.status;
    return undefined;
  };
  expect(await conversations()).toEqual({
    runId: firstRunId,
    pullRequestNumber: undefined,
    conversations: [],
    decisions: [],
  });
  const add = async (
    title: string | undefined,
    body: string,
    runId = firstRunId,
    writer?: { provider: 'claude'; model: string; effort: 'xhigh' },
  ) => {
    const answer = Schema.decodeUnknownSync(
      walkthroughConversationsResponseSchema,
    )(
      await read(session, {
        method: 'POST',
        path: `${worktreeRoot(runId)}/messages`,
        body: {
          writer,
          anchor:
            title === undefined
              ? { kind: 'walkthrough' }
              : { kind: 'stop', title },
          text: body,
        },
      }),
    );
    const last = answer.conversations.at(-1)?.messages.at(-2);
    return text(last?.id);
  };
  const kept = await add('Kept step', 'Why here?');
  await expect
    .poll(() => agentState(kept), { timeout: 10000 })
    .toBe('answered');
  const view = await conversations();
  const reply = view.conversations[0]?.messages[1];
  expect(reply).toMatchObject({
    author: 'agent',
    replyTo: kept,
    state: {
      status: 'answered',
      text: 'It keeps the retry local.',
    },
  });
  expect(await conversations()).toEqual(view);
  const missing = await session.send({
    method: 'POST',
    path: `${worktreeRoot()}/messages/nope/retry`,
  });
  expect(missing.status).toBe(404);
  expect(missing.body).toEqual(
    apiError(404, 'Not Found', 'Walkthrough message not found'),
  );
  const unknownStop = await session.send({
    method: 'POST',
    path: `${worktreeRoot(firstRunId)}/messages`,
    body: {
      anchor: { kind: 'stop', title: 'No such step' },
      text: 'Why?',
    },
  });
  expect(unknownStop.status).toBe(404);
  await writeFile(agentFails, '');
  const removed = await add('Removed step', 'Should this stay?');
  await expect
    .poll(() => agentState(removed), { timeout: 10000 })
    .toBe('failed');
  await rm(agentFails);
  await read(session, {
    method: 'POST',
    path: `${worktreeRoot()}/messages/${removed}/retry`,
  });
  await expect
    .poll(() => agentState(removed), { timeout: 10000 })
    .toBe('answered');
  await session.writeFile('conversation.txt', 'Advance.\n');
  await session.git('add', 'conversation.txt');
  await session.git('commit', '-m', 'Advance the head');
  const headB = (await session.git('rev-parse', 'HEAD')).trim();
  const secondRunId = await write([stop('Kept step', 'src/kept.ts')], 423);
  displayedRunId = secondRunId;
  const refreshed = await conversations();
  expect(refreshed.runId).toBe(secondRunId);
  expect(refreshed.pullRequestNumber).toBe(423);
  expect(
    refreshed.conversations.map((conversation) => [
      conversation.runId,
      conversation.anchor,
    ]),
  ).toEqual([
    [firstRunId, { kind: 'stop', title: 'Kept step' }],
    [firstRunId, { kind: 'walkthrough' }],
  ]);
  const onPull = await add('Kept step', 'Ship it this way?', secondRunId, {
    provider: 'claude',
    model: 'sonnet',
    effort: 'xhigh',
  });
  await expect
    .poll(() => agentState(onPull), { timeout: 10000 })
    .toBe('answered');
  const answerArgs = list(
    JSON.parse(
      (await readFile(join(session.projectHome, 'answer-writer-args'), 'utf8'))
        .trim()
        .split('\n')
        .at(-1) ?? 'null',
    ),
  ).map(text);
  expect(answerArgs[answerArgs.indexOf('--model') + 1]).toBe('sonnet');
  expect(answerArgs[answerArgs.indexOf('--effort') + 1]).toBe('xhigh');
  expect(answerArgs).not.toContain('--resume');
  const branchA = await add(
    undefined,
    'Only branch A should see this.',
    secondRunId,
  );
  await session.git('switch', '-c', 'conversation-branch-b');
  const branchBRunId = await write([stop('Kept step', 'src/kept.ts')], 424);
  displayedRunId = branchBRunId;
  const branchB = await add(
    undefined,
    'Only branch B should see this.',
    branchBRunId,
  );
  await session.git('switch', currentBranch);
  displayedRunId = secondRunId;
  const branchRead = Schema.decodeUnknownSync(readWalkthroughResponseSchema)(
    await read(session, {
      method: 'GET',
      path: `/api/worktrees/${session.worktreeId}/walkthrough`,
    }),
  );
  expect(branchRead.walkthrough?.id).toBe(secondRunId);
  const onA = await conversations();
  expect(onA.runId).toBe(secondRunId);
  expect(onA.pullRequestNumber).toBe(423);
  expect(JSON.stringify(onA)).not.toContain('Only branch B');
  const pinnedB = await read(session, {
    method: 'GET',
    path: worktreeRoot(branchBRunId),
  });
  expect(pinnedB.runId).toBe(branchBRunId);
  const foreign: WalkthroughJob = {
    run: {
      id: 'foreign-run',
      projectId: session.projectId,
      worktreeId: 'f'.repeat(32),
      baseOid: headB,
      baseRef: 'refs/heads/main',
      contentTreeOid: headB,
      includesUncommitted: false,
      headOid: headB,
      writer: { provider: 'claude', model: 'fixture', effort: 'high' },
      createdAt: '2026-11-09T00:00:00.000Z',
      state: { status: 'queued' },
    },
    worktreePath: session.repository,
    patch: '',
    files: [],
  };
  seedStoredWalkthroughs(
    join(session.projectHome, session.fixture.folders.state),
    { jobs: [foreign] },
  );
  for (const request of [
    { method: 'GET', path: worktreeRoot('foreign-run') },
    {
      method: 'POST',
      path: `${worktreeRoot('foreign-run')}/messages`,
      body: { anchor: { kind: 'walkthrough' }, text: 'Foreign target' },
    },
    {
      method: 'POST',
      path: `${worktreeRoot('foreign-run')}/messages/${branchA}/retry`,
    },
  ] as const) {
    const refused = await session.send(request);
    expect(refused.status).toBe(404);
  }
  const wrongRetry = await session.send({
    method: 'POST',
    path: `${worktreeRoot()}/messages/${branchB}/retry`,
  });
  expect(wrongRetry.status).toBe(404);
  await session.git(
    'remote',
    'set-url',
    'origin',
    'https://github.com/someone/public-fork.git',
  );
  await session.git('branch', 'conversation-start-base');
  await session.writeFile('conversation.txt', 'Advance again.\n');
  await session.git('add', 'conversation.txt');
  await session.git('commit', '-m', 'Advance for a pull request start');
  const startedWithPull = await read(session, {
    method: 'POST',
    path: `/api/worktrees/${session.worktreeId}/walkthrough`,
    body: { base: 'refs/heads/conversation-start-base' },
  });
  expect(startedWithPull.pullRequestRepository).toEqual({
    owner: 'someone',
    repo: 'public-fork',
  });
  expect(
    server.routes
      .filter(
        (route) =>
          route.includes('/walkthrough') &&
          !route.includes('/walkthrough-settings'),
      )
      .toSorted(),
  ).toEqual(WALKTHROUGH_ROUTES);
  const registered = server.routes.filter((route) =>
    route.includes('/conversations'),
  );
  const requested = await server.requestedRoutes();
  expect(() => handlerCoverage([{ registered, requested }])).not.toThrow();
});

test('announces screenshots attached to a ready walkthrough to a client that is already following it', async ({
  session,
  server,
}) => {
  const writer = await scriptedWalkthroughs(session, server.manifestPath, {
    answer: 'Unused.',
    failurePath: join(session.projectHome, 'evidence-writer-fails'),
    postsPath: join(session.projectHome, 'evidence-posts'),
  });
  await session.git('branch', 'evidence-live-base');
  await session.writeFile('evidence-live.txt', 'Shown in a screenshot.\n');
  await session.git('add', 'evidence-live.txt');
  await session.git('commit', '-m', 'Prepare live evidence fixture');
  const run = await writer.write(
    walkthroughDraft('Live evidence', [
      {
        title: 'Shown step',
        files: [{ note: 'Owns the behavior', paths: ['evidence-live.txt'] }],
      },
    ]),
    { base: 'refs/heads/evidence-live-base' },
  );
  const client = await session.live();
  try {
    await client.follow({
      projects: [session.projectId],
      worktrees: [
        {
          projectId: session.projectId,
          worktreeId: session.worktreeId,
          paths: [],
        },
      ],
    });
    await client.next((notice) => notice.type === 'subscribed');
    const bytes = Uint8Array.from([137, 80, 78, 71]);
    await writer.attachEvidence(run.id, 1, [
      {
        id: 'earlier-screen',
        mediaType: 'image/png',
        caption: 'The previous screen',
        bytes,
      },
      {
        id: 'live-screen',
        mediaType: 'image/png',
        caption: 'The live screen',
        bytes,
      },
    ]);
    await client.next(
      (notice) =>
        notice.type === 'worktree' &&
        notice.change === 'git' &&
        notice.worktreeId === session.worktreeId,
      5000,
    );
  } finally {
    await client.close();
  }
  const path = `/api/worktrees/${session.worktreeId}/walkthrough`;
  const shown = Schema.decodeUnknownSync(readWalkthroughResponseSchema)(
    await read(session, { method: 'GET', path }),
  );
  expect(
    shown.walkthrough?.state.status === 'ready'
      ? shown.walkthrough.state.content.stops[0]?.pictures
      : undefined,
  ).toEqual([
    {
      assetId: 'earlier-screen',
      label: 'Before',
      shows: 'The previous screen',
    },
    { assetId: 'live-screen', label: 'After', shows: 'The live screen' },
  ]);
  const asset = await fetch(
    `${session.address}${path}/${run.id}/assets/live-screen`,
    {
      headers: {
        authorization: `Bearer ${server.credential}`,
        origin: session.address,
      },
    },
  );
  expect(Buffer.from(await asset.arrayBuffer())).toEqual(
    Buffer.from([137, 80, 78, 71]),
  );
});

test('counts the open calls once a walkthrough is opened, records a decision on a step with who made it, keeps it after a refresh, clears it and refuses a step or option the walkthrough does not offer', async ({
  session,
  server,
}) => {
  const writer = await scriptedWalkthroughs(session, server.manifestPath, {
    answer: 'Unused.',
    failurePath: join(session.projectHome, 'decision-writer-fails'),
    postsPath: join(session.projectHome, 'decision-posts'),
  });
  await session.git('branch', 'decision-base');
  await session.writeFile('decision.txt', 'A change with a call to make.\n');
  await session.git('add', 'decision.txt');
  await session.git('commit', '-m', 'Add a change with a call');
  const choice = (
    question: string,
    labels: readonly string[],
  ): WalkthroughDraft['stops'][number]['attention'] => ({
    kind: 'cost',
    note: 'Both work.',
    decision: {
      question,
      options: labels.map((label, at) => ({
        label,
        effect: `What ${label} means.`,
        implemented: at === 0,
      })),
    },
  });
  const run = await writer.write(
    walkthroughDraft('Decision fixture', [
      {
        title: 'Choose the storage',
        attention: choice('Which store?', ['SQLite', 'Files']),
      },
      {
        title: 'Write on every change',
        attention: choice('Is that acceptable?', []),
      },
      { title: 'Nothing to decide' },
    ]),
    { base: 'refs/heads/decision-base' },
  );
  const root = `/api/worktrees/${session.worktreeId}/walkthrough/${run.id}`;
  const decide = (step: number, body: object, runId = run.id) =>
    session.send({
      method: 'PUT',
      path: `/api/worktrees/${session.worktreeId}/walkthrough/${runId}/steps/${step}/decision`,
      body,
    });
  const summary = (body: unknown) =>
    Schema.decodeUnknownSync(walkthroughConversationsResponseSchema)(
      body,
    ).decisions.map(({ decidedBy, decidedAt, ...decision }) => ({
      ...decision,
      decidedBy: decidedBy.kind,
      dated: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(decidedAt),
    }));
  const decisions = async () =>
    summary(
      await read(session, { method: 'GET', path: `${root}/conversations` }),
    );
  expect(await decisions()).toEqual([]);

  const standing = async () => {
    const inventory = await read(session, {
      method: 'GET',
      path: '/api/inventory',
    });
    return list(inventory.projects)
      .flatMap((project) => list(record(project).worktrees))
      .map(record)
      .find((worktree) => worktree.id === session.worktreeId)?.walkthrough;
  };
  const ready = { runId: run.id, state: 'ready' };
  expect(await standing()).toEqual({ ...ready, opened: false, openCalls: 2 });
  const opened = () =>
    session.send({ method: 'PUT', path: `${root}/opened`, body: {} });
  expect(await opened()).toMatchObject({ status: 200, body: true });
  expect(await opened()).toMatchObject({ status: 200, body: false });
  expect(await standing()).toEqual({ ...ready, opened: true, openCalls: 2 });

  const chosen = await decide(1, { decided: true, option: 'SQLite' });
  expect(chosen.status).toBe(200);
  const afterChoice = summary(chosen.body);
  expect(afterChoice).toEqual([
    { step: 1, option: 'SQLite', decidedBy: 'device', dated: true },
  ]);
  expect(await decisions()).toEqual(afterChoice);

  expect((await decide(2, { decided: true })).status).toBe(200);
  expect(await decisions()).toEqual([
    afterChoice[0],
    { step: 2, option: undefined, decidedBy: 'device', dated: true },
  ]);
  expect(await standing()).toEqual({ ...ready, opened: true, openCalls: 0 });

  const before = await decisions();
  for (const [step, body] of [
    [1, { decided: true, option: 'Postgres' }],
    [2, { decided: true, option: 'Yes' }],
    [3, { decided: true }],
    [4, { decided: true }],
  ] as const) {
    const refused = await decide(step, body);
    expect(refused.status, `step ${step}`).toBe(404);
    expect(refused.body).toEqual(
      apiError(
        404,
        'Not Found',
        'This call or option is not in the walkthrough',
      ),
    );
  }
  const foreign = await decide(
    1,
    { decided: true, option: 'Files' },
    '00000000-0000-4000-8000-000000000001',
  );
  expect(foreign.status).toBe(404);
  expect(await decisions()).toEqual(before);

  expect((await decide(1, { decided: false })).status).toBe(200);
  expect((await decisions()).map(({ step }) => step)).toEqual([2]);

  const registered = server.routes.filter((route) =>
    /\/(steps|opened)/.test(route),
  );
  expect(registered).toHaveLength(2);
  const requested = await server.requestedRoutes();
  expect(() => handlerCoverage([{ registered, requested }])).not.toThrow();
});
