import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type Socket } from 'node:net';
import { join } from 'node:path';
import { expect } from 'vite-plus/test';
import { apiError } from '../kit/answers.ts';
import { askServerOwner } from '../kit/owner.ts';
import { read } from '../kit/requests.ts';
import { handlerCoverage } from '../kit/route-coverage.ts';
import { test } from '../kit/server-test.ts';
import { list, record, text } from '../kit/session.ts';

function commentsView(value: unknown) {
  const view = record(value);
  return {
    ...view,
    markdown: text(view.markdown),
    comments: list(view.comments).map(record),
  };
}

const PATCH =
  '@@ -1 +1,3 @@\n-const old = 0;\n+const a = 1;\n+const b = 2;\n+const c = 3;';
const COMPARISON_CHANGED =
  'The pull request changed while reading its files. Preview the review again.';

test('posts and stores the confirmed text once, preserves current drafts, and refuses a changed comparison', async ({
  session,
  server,
}) => {
  const manifest = record(
    JSON.parse(await readFile(server.manifestPath, 'utf8')),
  );
  const ghPath = join(text(manifest.bin), 'gh');
  const statePath = join(session.projectHome, 'comments-gh-state.json');
  const reviewsPath = join(session.projectHome, 'comments-gh-reviews');
  const branch = (await session.git('branch', '--show-current')).trim();
  await session.git(
    'remote',
    'add',
    'origin',
    'https://github.com/fixture/project.git',
  );
  await mkdir(join(session.repository, 'src'), { recursive: true });
  await session.writeFile(
    'src/app.ts',
    'const a = 1;\nconst b = 2;\nconst c = 3;\n',
  );
  await session.git('add', 'src/app.ts');
  await session.git('commit', '-m', 'Add the reviewed file');
  const headOid = (await session.git('rev-parse', 'HEAD')).trim();
  const base = 'b'.repeat(40);
  const changed = 'e'.repeat(40);
  const state: {
    base: string;
    baseRef: string;
    head: string;
    number: number;
    gate: boolean;
    changeOnFiles?: 'base' | 'head' | 'advance';
    refusal?: string;
  } = { base, baseRef: 'main', head: headOid, number: 7, gate: false };
  const gatePath = join(session.projectHome, 'reviews.sock');
  const waiting = new Set<Socket>();
  const gate = createServer((socket) => {
    waiting.add(socket);
    socket.once('close', () => waiting.delete(socket));
    if (waiting.size === 2) for (const peer of waiting) peer.end();
  });
  const save = () => writeFile(statePath, JSON.stringify(state));
  await save();
  await writeFile(reviewsPath, '');
  await writeFile(
    ghPath,
    `#!${process.execPath}
import fs from 'node:fs';
import { connect } from 'node:net';
const args = process.argv.slice(2);
const fixture = JSON.parse(fs.readFileSync(${JSON.stringify(statePath)}, 'utf8'));
const endpoint = args.find(arg => arg.startsWith('repos/')) ?? '';
const empty = { nodes: [], pageInfo: { hasNextPage: false, hasPreviousPage: false } };
const pr = { number: fixture.number, title: 'Comment fixture', url: 'https://github.com/fixture/project/pull/' + fixture.number, state: 'OPEN', isDraft: false, author: { login: 'fixture' }, headRefName: ${JSON.stringify(branch)}, baseRefName: 'main', updatedAt: '2026-11-10T00:00:00Z', headRefOid: fixture.head, body: '', bodyHTML: '', mergeable: 'MERGEABLE', commits: { nodes: [] }, labels: empty, comments: empty, reviews: empty, reviewThreads: empty };
if (args[0] === 'auth' && args[1] === 'status') console.log(JSON.stringify(['fixture']));
else if (args[0] === 'auth' && args[1] === 'token') console.log('fixture-token');
else if (endpoint.endsWith('/reviews') && fixture.refusal) {
  fs.writeSync(2, fixture.refusal + '\\n');
  process.exit(1);
} else if (endpoint.endsWith('/reviews')) {
  fs.appendFileSync(${JSON.stringify(reviewsPath)}, fs.readFileSync(0, 'utf8') + '\\n');
  console.log(JSON.stringify({ html_url: 'https://github.com/fixture/project/pull/7#pullrequestreview-1' }));
} else if (endpoint.includes('/compare/')) {
  const base = endpoint.split('/compare/')[1].split('...')[0];
  console.log(JSON.stringify({merge_base_commit:{sha:base === ${JSON.stringify(changed)} ? base : ${JSON.stringify(base)}}}));
} else if (endpoint.endsWith('&page=1')) {
  console.log(JSON.stringify(Array.from({ length: 100 }, (_, i) => ({ filename: 'docs/page-' + i + '.md' }))));
} else if (endpoint.endsWith('&page=2')) {
  if (fixture.changeOnFiles) {
    if (fixture.changeOnFiles === 'advance') fixture.base = 'd'.repeat(40);
    else fixture[fixture.changeOnFiles] = ${JSON.stringify(changed)};
    delete fixture.changeOnFiles;
    fs.writeFileSync(${JSON.stringify(statePath)}, JSON.stringify(fixture));
  }
  console.log(JSON.stringify([{ filename: 'src/app.ts', patch: ${JSON.stringify(PATCH)} }]));
}
else if (endpoint.endsWith('/pulls/' + fixture.number)) console.log(JSON.stringify({ base: { sha: fixture.base,ref:fixture.baseRef }, head: { sha: fixture.head }, user: { login: 'fixture' } }));
else if (args.includes('graphql')) {
  if (fixture.gate && args.some(arg => arg.includes('query PullRequestOfBranch'))) {
    await new Promise((resolve, reject) => {
      const socket = connect(${JSON.stringify(gatePath)});
      socket.once('end', resolve);
      socket.once('error', reject);
    });
  }
  console.log(JSON.stringify({ data: { repository: { pullRequest: pr, pullRequests: { nodes: [{ ...pr, isCrossRepository: false }] }, open: { totalCount: 1, nodes: [pr], pageInfo: { hasNextPage: false } }, recent: empty } } }));
}
else console.log('{}');
`,
    { mode: 0o755 },
  );
  try {
    const root = `/api/worktrees/${session.worktreeId}/comments`;
    const view = async (
      method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
      path: string,
      body?: object,
    ) =>
      commentsView(
        await read(session, {
          method,
          path,
          ...(body === undefined ? {} : { body }),
        }),
      );
    const preview = async () =>
      read(session, { method: 'GET', path: `${root}/review` });

    const initial = await view('GET', root);
    expect(initial).toMatchObject({ branch, headOid, comments: [] });
    expect(await preview()).toMatchObject({
      kind: 'available',
      deciding: 'own-pull-request',
      readOid: headOid,
      inline: [],
      general: [],
    });

    const inline = await view('POST', root, {
      anchor: {
        kind: 'lines',
        path: 'src/app.ts',
        side: 'additions',
        start: 1,
        end: 2,
        text: 'const a = 1;\nconst b = 2;',
      },
      text: 'Name these',
    });
    expect(inline.comments).toMatchObject([
      {
        anchor: { kind: 'lines', path: 'src/app.ts', start: 1, end: 2 },
        text: 'Name these',
        headOid,
        outdated: false,
        publication: { status: 'draft' },
      },
    ]);
    const lineId = text(inline.comments[0]?.id);
    const withFile = await view('POST', root, {
      anchor: { kind: 'file', path: 'README.md' },
      text: 'Is this still true?',
    });
    expect(withFile.comments).toHaveLength(2);
    const fileId = text(
      withFile.comments.find((comment) => comment.id !== lineId)?.id,
    );
    const edited = await view('PATCH', `${root}/${lineId}`, {
      text: 'Name these constants',
    });
    expect(
      edited.comments.find((comment) => comment.id === lineId),
    ).toMatchObject({
      text: 'Name these constants',
      publication: { status: 'draft' },
    });
    expect(edited.markdown).toContain('Name these constants');
    expect(await view('GET', root)).toEqual(edited);
    expect(
      commentsView(
        await askServerOwner(
          session.dataDirectory,
          'GET',
          `/worktree-comments?path=${encodeURIComponent(session.repository)}`,
        ),
      ),
    ).toEqual(edited);

    const written = 'const a = 1;\nconst b = 2;\nconst c = 3;\n';
    await session.writeFile('src/app.ts', `// Added above\n${written}`);
    const below = await view('GET', root);
    expect(
      below.comments.find((comment) => comment.id === lineId),
    ).toMatchObject({
      anchor: { start: 2, end: 3 },
      movedFrom: { start: 1, end: 2 },
      outdated: false,
    });
    expect(await preview()).toMatchObject({
      inline: [{ id: lineId, startLine: 1, line: 2 }],
    });
    await session.writeFile('src/app.ts', written.replace('b = 2', 'b = 4'));
    expect(
      (await view('GET', root)).comments.find(
        (comment) => comment.id === lineId,
      ),
    ).toMatchObject({ anchor: { start: 1, end: 2 }, outdated: true });
    await session.writeFile('src/app.ts', written);

    const missing = `${root}/00000000-0000-4000-8000-000000000001`;
    for (const request of [
      { method: 'PATCH', path: missing, body: { text: 'Lost' } },
      { method: 'DELETE', path: missing },
    ] as const) {
      const refused = await session.send(request);
      expect(refused.status, request.method).toBe(404);
      expect(refused.body).toEqual(
        apiError(404, 'Not Found', 'This comment no longer exists.'),
      );
    }

    const temporary = await view('POST', root, {
      anchor: { kind: 'file', path: 'README.md' },
      text: 'Remove this draft.',
    });
    const temporaryId = text(
      temporary.comments.find(
        (comment) => comment.text === 'Remove this draft.',
      )?.id,
    );

    state.changeOnFiles = 'head';
    await save();
    const movedHead = await session.send({
      method: 'GET',
      path: `${root}/review`,
    });
    expect.soft(movedHead.status).toBe(409);
    expect
      .soft(movedHead.body)
      .toEqual(apiError(409, 'Conflict', COMPARISON_CHANGED));
    expect(record(JSON.parse(await readFile(statePath, 'utf8'))).head).toBe(
      changed,
    );
    expect(await readFile(reviewsPath, 'utf8')).toBe('');
    expect(
      (await view('GET', root)).comments.map(({ publication }) => publication),
    ).toEqual([{ status: 'draft' }, { status: 'draft' }, { status: 'draft' }]);
    delete state.changeOnFiles;
    await save();

    state.changeOnFiles = 'advance';
    await save();
    const { general, ...planned } = record(await preview());
    expect(record(JSON.parse(await readFile(statePath, 'utf8'))).base).toBe(
      'd'.repeat(40),
    );
    delete state.changeOnFiles;
    expect(planned).toEqual({
      kind: 'available',
      pullRequest: {
        owner: 'fixture',
        repo: 'project',
        number: 7,
        url: 'https://github.com/fixture/project/pull/7',
        title: 'Comment fixture',
      },
      comparison: { headOid, baseRef: 'main', mergeBaseOid: base },
      readOid: headOid,
      deciding: 'own-pull-request',
      inline: [
        {
          id: lineId,
          path: 'src/app.ts',
          side: 'RIGHT',
          startLine: 1,
          line: 2,
          body: 'Name these constants',
        },
      ],
    });
    expect(list(general)).toHaveLength(2);
    expect(list(general)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: fileId,
          reason: 'file',
          body: 'Is this still true?',
        }),
        expect.objectContaining({
          id: temporaryId,
          reason: 'file',
          body: 'Remove this draft.',
        }),
      ]),
    );
    const publish = (body: object) =>
      session.send({ method: 'POST', path: `${root}/review`, body });

    const confirmation = {
      pullRequest: { owner: 'fixture', repo: 'project', number: 7 },
      comparison: planned.comparison,
      verdict: 'comment',
      summary: 'Two notes.',
      bodies: {
        [lineId]: 'Keep the names and document why.',
        [fileId]: 'Clarify when this is still true.',
        [temporaryId]: 'Remove this draft.',
      },
    };
    const { comparison: _comparison, ...legacy } = confirmation;
    expect((await publish({ ...legacy, headOid })).status).toBe(400);
    const stale = await publish({
      ...confirmation,
      comparison: { ...record(planned.comparison), headOid: 'f'.repeat(40) },
    });
    expect(stale.status).toBe(409);
    expect(stale.body).toEqual(
      apiError(
        409,
        'Conflict',
        'The pull request has new commits since this preview. Review it again before posting.',
      ),
    );
    expect(await readFile(reviewsPath, 'utf8')).toBe('');

    state.base = changed;
    await save();
    const rewritten = await publish(confirmation);
    expect(rewritten.status).toBe(409);
    expect(await readFile(reviewsPath, 'utf8')).toBe('');
    state.base = 'c'.repeat(40);
    state.baseRef = 'release';
    await save();
    expect((await publish(confirmation)).status).toBe(409);
    expect(await readFile(reviewsPath, 'utf8')).toBe('');
    expect(
      (await view('GET', root)).comments.map(({ publication }) => publication),
    ).toEqual([{ status: 'draft' }, { status: 'draft' }, { status: 'draft' }]);
    state.baseRef = 'main';
    state.number = 8;
    await save();
    const redirected = await publish(confirmation);
    expect(redirected.status).toBe(409);
    expect(redirected.body).toEqual(
      apiError(
        409,
        'Conflict',
        'The destination pull request changed. Go back and preview the review again.',
      ),
    );
    state.number = 7;
    await save();

    await session.writeFile(
      'src/app.ts',
      'const a = 10;\nconst b = 2;\nconst c = 3;\n',
    );
    const phoneEdit = await read(session, {
      method: 'PATCH',
      path: `${root}/${lineId}`,
      auth: 'desktop',
      body: { text: 'Keep the names but explain why.' },
    });
    expect(commentsView(phoneEdit).comments).toContainEqual(
      expect.objectContaining({
        id: lineId,
        text: 'Keep the names but explain why.',
      }),
    );
    const afterDelete = await view('DELETE', `${root}/${temporaryId}`);
    expect(afterDelete.comments.map(({ id }) => id)).toEqual(
      expect.arrayContaining([lineId, fileId]),
    );
    expect(afterDelete.comments).toHaveLength(2);
    const addedLater = await view('POST', root, {
      anchor: { kind: 'file', path: 'README.md' },
      text: 'Leave this for a later review.',
    });
    const addedLaterId = text(
      addedLater.comments.find(
        (comment) => comment.text === 'Leave this for a later review.',
      )?.id,
    );

    await new Promise<void>((resolve, reject) => {
      gate.once('error', reject);
      gate.listen(gatePath, resolve);
    });
    state.gate = true;
    await save();
    const responses = await Promise.all([
      publish(confirmation),
      publish(confirmation),
    ]);
    expect(responses.map((result) => result.status)).toEqual(
      expect.arrayContaining([200, 409]),
    );
    state.gate = false;
    await save();
    const refused = responses.find((result) => result.status === 409);
    expect(refused?.body).toEqual(
      apiError(
        409,
        'Conflict',
        'There are no drafts left to post. Go back to see the current comments.',
      ),
    );
    const published = responses.find((result) => result.status === 200)!;
    const answer = record(published.body);
    const url = 'https://github.com/fixture/project/pull/7#pullrequestreview-1';
    expect(answer.url).toBe(url);
    expect(
      commentsView(answer.view)
        .comments.filter(({ id }) => id !== addedLaterId)
        .map((comment) => {
          const publication = record(comment.publication);
          return {
            text: comment.text,
            status: publication.status,
            url: publication.url,
            dated: typeof publication.publishedAt === 'string',
          };
        }),
    ).toEqual([
      {
        text: 'Keep the names and document why.',
        status: 'published',
        url,
        dated: true,
      },
      {
        text: 'Clarify when this is still true.',
        status: 'published',
        url,
        dated: true,
      },
    ]);
    const posted = (await readFile(reviewsPath, 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map((line): unknown => JSON.parse(line));
    expect(posted).toHaveLength(1);
    expect(posted[0]).toMatchObject({
      commit_id: headOid,
      event: 'COMMENT',
    });
    const review = record(posted[0]);
    expect(text(review.body)).toContain(
      '**src/app.ts:1-2**\n\nKeep the names and document why.',
    );
    expect(text(review.body)).toContain('Two notes.');
    expect(text(review.body)).toContain('Clarify when this is still true.');
    expect(text(review.body)).not.toContain('Keep the names but explain why.');
    expect(text(review.body)).not.toContain('Remove this draft.');
    expect(text(review.body)).not.toContain('Leave this for a later review.');
    expect(review.comments ?? []).toEqual([]);
    expect(await preview()).toMatchObject({
      kind: 'available',
      inline: [],
      general: [
        expect.objectContaining({
          id: addedLaterId,
          body: 'Leave this for a later review.',
        }),
      ],
    });

    for (const request of [
      {
        method: 'PATCH',
        path: `${root}/${lineId}`,
        body: { text: 'Too late.' },
      },
      { method: 'DELETE', path: `${root}/${fileId}` },
    ] as const) {
      const refused = await session.send(request);
      expect(refused.status, request.method).toBe(409);
      expect(refused.body).toEqual(
        apiError(
          409,
          'Conflict',
          'This comment has already been posted. Refresh to see the published review.',
        ),
      );
    }
    expect(await view('GET', root)).toEqual(commentsView(answer.view));

    const existingReviews = await readFile(reviewsPath, 'utf8');
    state.changeOnFiles = 'base';
    await save();
    const movedBase = await publish({
      ...confirmation,
      bodies: { [addedLaterId]: 'Leave this for a later review.' },
    });
    expect.soft(movedBase.status).toBe(409);
    expect
      .soft(movedBase.body)
      .toEqual(apiError(409, 'Conflict', COMPARISON_CHANGED));
    const comparison = record(JSON.parse(await readFile(statePath, 'utf8')));
    expect(comparison).toMatchObject({ base: changed, head: headOid });
    expect.soft(await readFile(reviewsPath, 'utf8')).toBe(existingReviews);
    expect((await view('GET', root)).comments).toContainEqual(
      expect.objectContaining({
        id: addedLaterId,
        publication: { status: 'draft' },
      }),
    );

    delete state.changeOnFiles;
    await save();
    const left = await view('POST', root, {
      anchor: {
        kind: 'lines',
        path: 'src/app.ts',
        side: 'deletions',
        start: 1,
        end: 1,
        text: 'const old = 0;',
      },
      text: 'Keep the old default.',
    });
    const leftId = text(
      left.comments.find((comment) => comment.text === 'Keep the old default.')
        ?.id,
    );
    const original = await preview();
    expect(original.inline).toMatchObject([{ id: leftId, side: 'LEFT' }]);
    const reviewLeft = {
      ...confirmation,
      comparison: original.comparison,
      bodies: { [leftId]: 'Keep the old default.' },
    };
    state.base = changed;
    await save();
    expect((await publish(reviewLeft)).status).toBe(409);
    expect(await readFile(reviewsPath, 'utf8')).toBe(existingReviews);
    expect((await view('GET', root)).comments).toContainEqual(
      expect.objectContaining({ id: leftId, publication: { status: 'draft' } }),
    );
    const refreshed = await preview();
    expect(refreshed.comparison).toEqual({
      headOid,
      baseRef: 'main',
      mergeBaseOid: changed,
    });
    for (const [refusal, message] of [
      [
        'gh: Validation Failed: line must be part of the diff (HTTP 422)',
        'GitHub refused: Validation Failed: line must be part of the diff.',
      ],
      [
        'gh: API rate limit exceeded (HTTP 429)',
        'GitHub rate limit reached. Try again later.',
      ],
      [
        'gh: Not Found (HTTP 404)',
        'The chosen GitHub account cannot do this in this repository.',
      ],
    ] as const) {
      state.refusal = refusal;
      await save();
      const denied = await publish({
        ...reviewLeft,
        comparison: refreshed.comparison,
      });
      expect(denied.status, refusal).toBe(502);
      expect(record(denied.body).message).toBe(message);
    }
    delete state.refusal;
    await save();
    expect((await view('GET', root)).comments).toContainEqual(
      expect.objectContaining({ id: leftId, publication: { status: 'draft' } }),
    );
    expect(
      (await publish({ ...reviewLeft, comparison: refreshed.comparison }))
        .status,
    ).toBe(200);
    const newReviews = (await readFile(reviewsPath, 'utf8')).slice(
      existingReviews.length,
    );
    expect(JSON.parse(newReviews)).toMatchObject({
      commit_id: headOid,
      comments: [{ side: 'LEFT', line: 1, body: 'Keep the old default.' }],
    });

    const registered = server.routes.filter(
      (route) => route.includes('/worktree') && route.includes('comments'),
    );
    expect(registered.toSorted()).toEqual([
      'DELETE /api/worktrees/:worktreeId/comments/:commentId',
      'GET /api/worktrees/:worktreeId/comments',
      'GET /api/worktrees/:worktreeId/comments/review',
      'PATCH /api/worktrees/:worktreeId/comments/:commentId',
      'POST /api/worktrees/:worktreeId/comments',
      'POST /api/worktrees/:worktreeId/comments/review',
      'owner GET /worktree-comments',
    ]);
    const requested = await server.requestedRoutes();
    expect(() => handlerCoverage([{ registered, requested }])).not.toThrow();
  } finally {
    for (const socket of waiting) socket.destroy();
    if (gate.listening)
      await new Promise<void>((resolve) => gate.close(() => resolve()));
    await rm(ghPath, { force: true });
  }
});
