import { expect, test } from 'vite-plus/test';
import { Effect, Layer, Schema } from 'effect';
import { AtomRegistry } from 'effect/reactivity';
import { readBranchBases, readBranchChanges } from '@porcelain/client/changes';
import {
  createWorktreeConnection,
  type Transport,
} from '@porcelain/client/transport';
import { scheduledRegistry } from '../../../spec/kit/atom-registry';
import { apiErrorSchema } from '@porcelain/contracts/shared';
import { readServiceUpdateResponseSchema } from '@porcelain/contracts/access';
import {
  listPullRequestsResponseSchema,
  readCheckLogResponseSchema,
  readInventoryResponseSchema,
  readPullRequestResponseSchema,
  readPullStatusResponseSchema,
} from '@porcelain/contracts/projects';
import { readTextFileResponseSchema } from '@porcelain/contracts/files';
import {
  readChangesResponseSchema,
  listReviewedFilesResponseSchema,
  listFileCommitsResponseSchema,
  readCommitDiffsResponseSchema,
} from '@porcelain/contracts/changes';
import {
  walkthroughConversationsResponseSchema,
  readWalkthroughResponseSchema,
} from '@porcelain/contracts/walkthroughs';
import { reviewPreviewResponseSchema } from '@porcelain/contracts/comments';
import { createDemoTransport } from './demo-transport';
import { demoHead } from './demo-data';

const worktree = '/api/worktrees/9e939510f914ca5886ccab463c94166f';
const request = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

async function readDemoChanges(send: Transport) {
  return Schema.decodeUnknownSync(readChangesResponseSchema)(
    await (await send(`${worktree}/changes`)).json(),
  );
}

test('the demo computer has no managed service or update to install', async () => {
  const response = await createDemoTransport()('/api/service/update');
  expect(response.status).toBe(200);
  const update = Schema.decodeUnknownSync(readServiceUpdateResponseSchema)(
    await response.json(),
  );
  expect(update).toMatchObject({
    managed: false,
    available: false,
    canUpdate: false,
    running: false,
  });
});

test('a fresh demo exposes a navigable project and a complete sample Walkthrough', async () => {
  const send = createDemoTransport();
  const inventoryResponse = await send('/api/inventory');
  expect(inventoryResponse.status).toBe(200);
  const inventory = Schema.decodeUnknownSync(readInventoryResponseSchema)(
    await inventoryResponse.json(),
  );
  expect(inventory.projects[0]?.name).toBe('Hello Garden');
  const response = await send(`${worktree}/walkthrough`);
  const walkthrough = Schema.decodeUnknownSync(readWalkthroughResponseSchema)(
    await response.json(),
  );
  expect(walkthrough.walkthrough?.state.status).toBe('ready');
  expect(walkthrough.walkthrough?.state).toMatchObject({
    content: { title: 'A warmer welcome for every visitor' },
  });
  expect(walkthrough.capturedPatch).toBeUndefined();
  const excerpt = Schema.decodeUnknownSync(readWalkthroughResponseSchema)(
    await (
      await send(
        `${worktree}/walkthrough?excerptRunId=${walkthrough.walkthrough?.id}&excerptStep=1&excerptBlock=2`,
      )
    ).json(),
  );
  expect(excerpt.walkthrough).toBeUndefined();
  expect(excerpt.freshness).toBe('unknown');
  expect(excerpt.capturedRunId).toBe(walkthrough.walkthrough?.id);
  expect(excerpt.capturedPatch).toContain('+  const trimmed = name.trim();');
});

test('sample source is readable and file mutations require a real computer', async () => {
  const send = createDemoTransport();
  const response = await send(`${worktree}/text?path=README.md`);
  expect(response.status).toBe(200);
  const file = Schema.decodeUnknownSync(readTextFileResponseSchema)(
    await response.json(),
  );
  expect(file.text).toContain('# Hello Garden');
  const refused = await send(
    `${worktree}/files`,
    request('POST', {
      kind: 'write',
      path: 'README.md',
      text: 'Replace the sample',
      expectedFingerprint: file.contentFingerprint,
    }),
  );
  expect(refused.status).toBe(422);
  const after = Schema.decodeUnknownSync(readTextFileResponseSchema)(
    await (await send(`${worktree}/text?path=README.md`)).json(),
  );
  expect(after.text).toBe(file.text);
});

test('reviewed marks can be set and removed without changing another demo session', async () => {
  const send = createDemoTransport();
  const changes = await readDemoChanges(send);
  const fingerprint = changes.changes[0]?.fingerprint;
  const response = await send(
    `${worktree}/reviewed`,
    request('PUT', { path: 'src/welcome.ts', reviewed: true, fingerprint }),
  );
  expect(response.status).toBe(200);
  const marked = Schema.decodeUnknownSync(listReviewedFilesResponseSchema)(
    await response.json(),
  );
  expect(marked.marks.map((mark) => mark.path)).toEqual(['src/welcome.ts']);
  const unmarked = Schema.decodeUnknownSync(listReviewedFilesResponseSchema)(
    await (
      await send(`${worktree}/reviewed?path=src%2Fwelcome.ts`, {
        method: 'DELETE',
      })
    ).json(),
  );
  expect(unmarked.marks).toEqual([]);
  await send(
    `${worktree}/reviewed`,
    request('PUT', {
      path: 'src/welcome.ts',
      reviewed: true,
      fingerprint,
      scope: 'branch',
      base: 'refs/heads/main',
    }),
  );
  const worktreeMarks = Schema.decodeUnknownSync(
    listReviewedFilesResponseSchema,
  )(await (await send(`${worktree}/reviewed`)).json());
  expect(worktreeMarks.marks).toEqual([]);
  const fresh = createDemoTransport();
  expect(
    Schema.decodeUnknownSync(listReviewedFilesResponseSchema)(
      await (await fresh(`${worktree}/reviewed`)).json(),
    ).marks,
  ).toEqual([]);
});

test('questions get explicitly simulated replies and no unsupported action pretends to succeed', async () => {
  const send = createDemoTransport();
  const response = await send(
    `${worktree}/walkthrough/demo-welcome/conversations/messages`,
    request('POST', {
      anchor: { kind: 'walkthrough' },
      text: 'Why trim the name?',
    }),
  );
  expect(response.status).toBe(200);
  const view = Schema.decodeUnknownSync(walkthroughConversationsResponseSchema)(
    await response.json(),
  );
  const messages = view.conversations[0]?.messages ?? [];
  expect(messages[0]).toMatchObject({
    author: 'developer',
    text: 'Why trim the name?',
  });
  const replies = messages.flatMap((message) =>
    message.author === 'agent' && message.state.status === 'answered'
      ? [message.state.text]
      : [],
  );
  expect(replies).toHaveLength(1);
  expect(replies[0]).toContain('Simulated demo reply');
  expect((await send('https://another.example/api/inventory')).status).toBe(
    404,
  );
  expect(
    (await send('/api/worktrees/not-the-demo/text?path=README.md')).status,
  ).toBe(404);
  const unsupported = await send(`${worktree}/git/push`, request('POST', {}));
  expect(unsupported.status).toBe(422);
  expect(
    Schema.decodeUnknownSync(apiErrorSchema)(await unsupported.json()),
  ).toEqual({
    statusCode: 422,
    error: 'Unprocessable Entity',
    message:
      'This action needs a connected computer and is unavailable in the demo.',
  });
});

test('the sample file timeline opens a diff for that file', async () => {
  const send = createDemoTransport();
  const timeline = Schema.decodeUnknownSync(listFileCommitsResponseSchema)(
    await (await send(`${worktree}/file-commits?path=README.md`)).json(),
  );
  const oid = timeline.commits[0]?.commit.oid;
  const response = await send(
    `${worktree}/commits/${oid}/diffs`,
    request('POST', { paths: [['README.md']] }),
  );
  const answer = Schema.decodeUnknownSync(readCommitDiffsResponseSchema)(
    await response.json(),
  );
  expect(answer.diffs[0]?.paths).toEqual(['README.md']);
  expect(answer.diffs[0]?.content).toMatchObject({ kind: 'text' });
  const patches = answer.diffs.flatMap((diff) =>
    diff.content.kind === 'text' ? [diff.content.patch] : [],
  );
  expect(patches[0]).toContain('+# Hello Garden');
  expect(patches[0]).not.toContain('name.trim()');
});

test('branch marks survive a read and single or bulk removal uses the head branch', async () => {
  const send = createDemoTransport();
  const changes = await readDemoChanges(send);
  const fingerprint = changes.changes[0]?.fingerprint;
  const branchQuery =
    'scope=branch&branch=refs%2Fheads%2Ffeat%2Fwelcome-message';
  const read = async () =>
    Schema.decodeUnknownSync(listReviewedFilesResponseSchema)(
      await (await send(`${worktree}/reviewed?${branchQuery}`)).json(),
    );
  await send(
    `${worktree}/reviewed`,
    request('PUT', {
      scope: 'branch',
      base: 'refs/heads/main',
      path: 'src/welcome.ts',
      reviewed: true,
      fingerprint,
    }),
  );
  expect((await read()).marks.map((mark) => mark.path)).toEqual([
    'src/welcome.ts',
  ]);
  await send(`${worktree}/reviewed?${branchQuery}&path=src%2Fwelcome.ts`, {
    method: 'DELETE',
  });
  expect((await read()).marks).toEqual([]);
  await send(
    `${worktree}/reviewed-bulk`,
    request('PUT', {
      scope: 'branch',
      base: 'refs/heads/main',
      files: [
        { path: 'src/welcome.ts', fingerprint },
        { path: 'src/welcome.test.ts', fingerprint },
      ],
    }),
  );
  expect((await read()).marks.map((mark) => mark.path)).toEqual([
    'src/welcome.ts',
    'src/welcome.test.ts',
  ]);
  await send(
    `${worktree}/reviewed-bulk`,
    request('DELETE', {
      scope: 'branch',
      branch: 'refs/heads/feat/welcome-message',
      paths: ['src/welcome.ts'],
    }),
  );
  expect((await read()).marks.map((mark) => mark.path)).toEqual([
    'src/welcome.test.ts',
  ]);
  await send(
    `${worktree}/reviewed-bulk`,
    request('DELETE', {
      scope: 'branch',
      branch: 'refs/heads/feat/welcome-message',
      paths: ['src/welcome.test.ts'],
    }),
  );
  expect((await read()).marks).toEqual([]);
});

test('the sample branch comparison loads through the shared client using its advertised base', async () => {
  const { connection, close } = createWorktreeConnection(
    {
      environmentId: '83d90de8-793b-4f8c-ae11-b091581c9537',
      timeoutMs: 10_000,
      transport: createDemoTransport(),
    },
    undefined,
    Layer.empty,
  );
  const { registry } = scheduledRegistry();
  const selection = {
    connection,
    scope: {
      projectId: 'f5dd81bf-c039-4345-927a-e55315a50029',
      worktreeId: '9e939510f914ca5886ccab463c94166f',
    },
  };
  try {
    const bases = await Effect.runPromise(
      AtomRegistry.getResult(registry, readBranchBases(selection), {
        suspendOnWaiting: true,
      }),
    );
    const branch = await Effect.runPromise(
      AtomRegistry.getResult(
        registry,
        readBranchChanges({
          ...selection,
          ...(bases.defaultRef ? { base: bases.defaultRef } : {}),
        }),
        { suspendOnWaiting: true },
      ),
    );
    expect(branch.base?.ref).toBe('refs/heads/main');
    expect(branch.head.branch).toBe('refs/heads/feat/welcome-message');
    expect(branch.files.map((file) => file.path)).toEqual([
      'src/welcome.ts',
      'src/welcome.test.ts',
    ]);
  } finally {
    registry.dispose();
    await close();
  }
});

test('draft comments are added, edited and deleted, and an empty review has nothing to post', async () => {
  const send = createDemoTransport();
  const comments = `${worktree}/comments`;
  const read = async (response: Response) => {
    const view: unknown = await response.json();
    return Schema.decodeUnknownSync(
      Schema.Struct({
        markdown: Schema.String,
        comments: Schema.Array(
          Schema.Struct({ id: Schema.String, text: Schema.String }),
        ),
      }),
    )(view);
  };
  const added = await read(
    await send(
      comments,
      request('POST', {
        anchor: {
          kind: 'node',
          title: 'Choose the fallback greeting',
          node: 'greet',
        },
        text: 'Keep this short.',
      }),
    ),
  );
  const id = added.comments[0]?.id ?? '';
  expect(added.markdown).toContain(
    'greet · Choose the fallback greeting: Keep this short.',
  );
  const edited = await read(
    await send(`${comments}/${id}`, request('PATCH', { text: 'Shorter.' })),
  );
  expect(edited.comments.map((comment) => comment.text)).toEqual(['Shorter.']);
  expect(
    (await read(await send(`${comments}/${id}`, { method: 'DELETE' })))
      .comments,
  ).toEqual([]);
  const preview = Schema.decodeUnknownSync(reviewPreviewResponseSchema)(
    await (await send(`${comments}/review`)).json(),
  );
  expect(preview).toEqual({ kind: 'unavailable', reason: 'no-comments' });
});

test('a call is decided with its option and undone', async () => {
  const send = createDemoTransport();
  const decision = `${worktree}/walkthrough/demo-welcome/calls/1/0/decision`;
  const decide = async (body: unknown) =>
    Schema.decodeUnknownSync(walkthroughConversationsResponseSchema)(
      await (await send(decision, request('PUT', body))).json(),
    ).decisions;
  expect(await decide({ decided: true, option: 'Keep “friend”' })).toEqual([
    expect.objectContaining({ step: 1, call: 0, option: 'Keep “friend”' }),
  ]);
  expect(await decide({ decided: false })).toEqual([]);
});

const pull = '/api/projects/f5dd81bf-c039-4345-927a-e55315a50029/pull-requests';

test('the demo branch has a pull request whose failing check can be re-run before merging', async () => {
  const send = createDemoTransport();
  const list = Schema.decodeUnknownSync(listPullRequestsResponseSchema)(
    await (await send(pull)).json(),
  );
  expect(list).toMatchObject({
    kind: 'available',
    pullRequests: [
      { number: 7, headBranch: 'feat/welcome-message', state: 'open' },
    ],
  });
  const status = async () =>
    Schema.decodeUnknownSync(readPullStatusResponseSchema)(
      await (await send(`${pull}/7/status`)).json(),
    );
  const before = await status();
  expect(
    before.kind === 'available' &&
      before.status.checks.map((check) => [check.name, check.conclusion]),
  ).toEqual([
    ['Unit tests', 'SUCCESS'],
    ['Lint', 'FAILURE'],
    ['docs-preview', 'SUCCESS'],
  ]);
  const log = Schema.decodeUnknownSync(readCheckLogResponseSchema)(
    await (await send(`${pull}/7/jobs/202/log`)).json(),
  );
  expect(log.kind === 'available' && log.excerpt.lines.at(-1)).toEqual({
    text: 'Process completed with exit code 1.',
    level: 'error',
  });
  await send(
    `${pull}/7/rerun`,
    request('POST', {
      headSha: demoHead,
      target: { kind: 'failed-jobs', runId: 101 },
    }),
  );
  const after = await status();
  expect(
    after.kind === 'available' &&
      after.status.checks.map((check) => [check.name, check.jobId]),
  ).toEqual([
    ['Unit tests', 201],
    ['Lint', 203],
    ['docs-preview', undefined],
  ]);
  expect(after.kind === 'available' && after.status.checksSummary).toBe(
    'SUCCESS',
  );
  await send(
    `${pull}/7/merge`,
    request('POST', { method: 'squash', headSha: demoHead }),
  );
  const merged = Schema.decodeUnknownSync(readPullRequestResponseSchema)(
    await (await send(`${pull}/7`)).json(),
  );
  expect(merged.kind === 'available' && merged.pullRequest.state).toBe(
    'merged',
  );
});

test('a comment on the demo pull request joins its conversation', async () => {
  const send = createDemoTransport();
  await send(
    `${pull}/7/comments`,
    request('POST', {
      repository: { owner: 'porcelain-demo', repo: 'hello-garden' },
      comment: 'Ship it',
    }),
  );
  const read = Schema.decodeUnknownSync(readPullRequestResponseSchema)(
    await (await send(`${pull}/7`)).json(),
  );
  expect(
    read.kind === 'available' && read.pullRequest.timeline.at(-1),
  ).toMatchObject({
    kind: 'comment',
    body: 'Ship it',
  });
});

const draftsSchema = Schema.Struct({
  comments: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      text: Schema.String,
      publication: Schema.Struct({ status: Schema.String }),
    }),
  ),
});

async function drafts(response: Response) {
  return Schema.decodeUnknownSync(draftsSchema)(await response.json()).comments;
}

test('a draft on demo lines is previewed inline on pull request #7 and published', async () => {
  const send = createDemoTransport();
  const comments = `${worktree}/comments`;
  const added = await drafts(
    await send(
      comments,
      request('POST', {
        anchor: {
          kind: 'lines',
          path: 'src/welcome.ts',
          side: 'additions',
          start: 2,
          end: 2,
          text: '  const trimmed = name.trim();',
        },
        text: 'Why trim here?',
      }),
    ),
  );
  const id = added[0]?.id ?? '';
  await send(`${comments}/${id}`, request('PATCH', { text: 'Trim earlier?' }));
  const preview = Schema.decodeUnknownSync(reviewPreviewResponseSchema)(
    await (await send(`${comments}/review`)).json(),
  );
  if (preview.kind !== 'available') throw new Error('Expected a demo preview.');
  expect(preview).toMatchObject({
    kind: 'available',
    pullRequest: { owner: 'porcelain-demo', repo: 'hello-garden', number: 7 },
    inline: [
      {
        path: 'src/welcome.ts',
        side: 'RIGHT',
        line: 2,
        body: 'Trim earlier?',
      },
    ],
    general: [],
  });
  await send(
    `${comments}/review`,
    request('POST', {
      pullRequest: preview.pullRequest,
      comparison: preview.comparison,
      summary: '',
      bodies: { [id]: 'Trim earlier?' },
    }),
  );
  expect((await drafts(await send(comments)))[0]?.publication).toMatchObject({
    status: 'published',
  });
});
