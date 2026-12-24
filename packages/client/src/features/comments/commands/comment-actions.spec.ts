import { Deferred, Effect, Redacted } from 'effect';
import { ENVIRONMENT_PROTOCOL } from '@porcelain/contracts/shared';
import type { Transport } from '@porcelain/client/transport';
import { createRouteTransport } from '../../access/store/route-transport.ts';
import { expect, it } from 'vite-plus/test';
import {
  clientFixtures,
  readClientAtom,
} from '../../../../spec/kit/client-fixture.ts';
import {
  commentRemoval,
  commentReviewPost,
  commentReviewPreview,
  commentSaving,
  continueToReview,
  previewCommentReview,
  readReviewAhead,
  removeComment,
  saveComment,
} from './comment-actions.ts';
import { commentCommands } from './comments.ts';
import { keptReview, unconfirmedReview } from '../store/review-writing.ts';

const create = clientFixtures();
const scope = { projectId: 'project', worktreeId: '0'.repeat(32) };
const request = {
  pullRequest: { owner: 'o', repo: 'r', number: 7 },
  comparison: {
    headOid: 'a'.repeat(40),
    baseRef: 'main',
    mergeBaseOid: 'b'.repeat(40),
  },
  verdict: 'comment' as const,
  summary: '',
  bodies: { first: 'Please rename this.' },
};
const empty = {
  branch: 'feature',
  headOid: 'a'.repeat(40),
  comments: [],
  markdown: '',
};

it('hides only the comment being deleted, and brings it back with the reason when it stayed', async () => {
  const answer = Effect.runSync(Deferred.make<Response>());
  const { connection, registry } = create((target, init) =>
    init?.method === 'DELETE' && target.endsWith('/first')
      ? Effect.runPromise(Deferred.await(answer))
      : Promise.resolve(Response.json(empty)),
  );
  const first = { connection, scope, commentId: 'first' };
  const second = { connection, scope, commentId: 'second' };
  const stopFirst = registry.mount(commentRemoval(first));
  const stopSecond = registry.mount(commentRemoval(second));
  try {
    registry.set(removeComment(first), undefined);
    await expect
      .poll(() => registry.get(commentRemoval(first)).gone)
      .toBe(true);
    expect(registry.get(commentRemoval(second))).toEqual({
      pending: false,
      gone: false,
      failure: undefined,
    });
    Effect.runSync(
      Deferred.succeed(
        answer,
        Response.json(
          {
            statusCode: 404,
            error: 'Not Found',
            message: 'This comment was already deleted.',
          },
          { status: 404 },
        ),
      ),
    );
    await expect
      .poll(() => registry.get(commentRemoval(first)))
      .toEqual({
        pending: false,
        gone: false,
        failure: 'This comment was already deleted.',
      });
    expect(registry.get(commentRemoval(second)).failure).toBeUndefined();
  } finally {
    stopFirst();
    stopSecond();
  }
});

it('marks only the comment being saved as pending, and keeps the reason it was not saved beside it', async () => {
  const answer = Effect.runSync(Deferred.make<Response>());
  const sent: { method: string | undefined; path: string; body: unknown }[] =
    [];
  const { connection, registry } = create(async (target, init) => {
    const path = new URL(target, 'http://porcelain.test').pathname;
    if (init?.method === 'POST' || init?.method === 'PATCH') {
      sent.push({
        method: init.method,
        path,
        body: await new Response(init.body).json(),
      });
      if (init.method === 'POST')
        return Effect.runPromise(Deferred.await(answer));
    }
    return Response.json(empty);
  });
  const step = { kind: 'step', title: 'Rename the reader' } as const;
  const composer = { connection, scope, anchor: step };
  const reply = { connection, scope, anchor: step, from: 'answer-1' };
  const edit = { connection, scope, commentId: 'first' };
  const stops = [composer, reply, edit].map((target) =>
    registry.mount(commentSaving(target)),
  );
  try {
    registry.set(saveComment(reply), 'Quoted answer');
    await expect
      .poll(() => registry.get(commentSaving(reply)).pending)
      .toBe(true);
    expect(registry.get(commentSaving(composer))).toEqual({
      pending: false,
      saved: false,
      failure: undefined,
    });
    Effect.runSync(
      Deferred.succeed(
        answer,
        Response.json(
          {
            statusCode: 409,
            error: 'Conflict',
            message: 'The walkthrough moved on. Read it again.',
          },
          { status: 409 },
        ),
      ),
    );
    await expect
      .poll(() => registry.get(commentSaving(reply)))
      .toEqual({
        pending: false,
        saved: false,
        failure: 'The walkthrough moved on. Read it again.',
      });
    expect(registry.get(commentSaving(composer)).failure).toBeUndefined();
    registry.set(saveComment(edit), 'Please rename this.');
    await expect
      .poll(() => registry.get(commentSaving(edit)))
      .toEqual({ pending: false, saved: true, failure: undefined });
    expect(sent).toEqual([
      {
        method: 'POST',
        path: `/api/worktrees/${scope.worktreeId}/comments`,
        body: { anchor: step, text: 'Quoted answer' },
      },
      {
        method: 'PATCH',
        path: `/api/worktrees/${scope.worktreeId}/comments/first`,
        body: { text: 'Please rename this.' },
      },
    ]);
  } finally {
    for (const stop of stops) stop();
  }
});

it('hands over an available preview and explains an unavailable one', async () => {
  let answer: object = { kind: 'unavailable', reason: 'no-pull-request' };
  const { connection, registry } = create(() =>
    Promise.resolve(Response.json(answer)),
  );
  const selection = { connection, scope };
  const preview = previewCommentReview(selection);
  const stop = registry.mount(commentReviewPreview(selection));
  try {
    registry.set(preview, undefined);
    await expect(readClientAtom(registry, preview)).resolves.toBeUndefined();
    expect(registry.get(commentReviewPreview(selection))).toEqual({
      pending: false,
      ready: false,
      unavailable:
        'This branch has no open pull request. Push it and open one, or copy the comments for an agent.',
    });
    answer = {
      kind: 'available',
      pullRequest: {
        owner: 'o',
        repo: 'r',
        number: 7,
        url: 'https://github.com/o/r/pull/7',
        title: 'Change',
      },
      comparison: request.comparison,
      readOid: request.comparison.headOid,
      deciding: 'allowed' as const,
      inline: [],
      general: [],
    };
    registry.set(preview, undefined);
    await expect(readClientAtom(registry, preview)).resolves.toMatchObject({
      kind: 'available',
      pullRequest: { number: 7 },
    });
    expect(registry.get(commentReviewPreview(selection)).unavailable).toBe(
      undefined,
    );
  } finally {
    stop();
  }
});

it('continues with the review read ahead, and reads a fresh one each time the step opens', async () => {
  const heads = ['a'.repeat(40), 'c'.repeat(40)];
  const first = Effect.runSync(Deferred.make<Response>());
  const available = (headOid: string | undefined) =>
    Response.json({
      kind: 'available',
      pullRequest: {
        ...request.pullRequest,
        url: 'https://github.com/o/r/pull/7',
        title: 'Change',
      },
      comparison: { ...request.comparison, headOid },
      readOid: request.comparison.headOid,
      deciding: 'allowed',
      inline: [],
      general: [],
    });
  let reads = 0;
  const { connection, registry } = create(() => {
    reads += 1;
    return reads === 1
      ? Effect.runPromise(Deferred.await(first))
      : Promise.resolve(available(heads[reads - 1]));
  });
  const selection = { connection, scope };
  const next = continueToReview(selection);
  const open = () => {
    const stops = [
      registry.mount(commentReviewPreview(selection)),
      registry.mount(readReviewAhead(selection)),
      registry.mount(next),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  };
  const close = open();
  await expect.poll(() => reads).toBe(1);
  registry.set(next, undefined);
  expect(registry.get(next).waiting).toBe(true);
  Effect.runSync(Deferred.succeed(first, available(heads[0])));
  await expect(readClientAtom(registry, next)).resolves.toMatchObject({
    comparison: { headOid: heads[0] },
  });
  expect(reads).toBe(1);
  close();
  await expect
    .poll(() => registry.getNodes().has(readReviewAhead(selection)))
    .toBe(false);
  const closeAgain = open();
  try {
    registry.set(next, undefined);
    await expect(readClientAtom(registry, next)).resolves.toMatchObject({
      comparison: { headOid: heads[1] },
    });
    expect(reads).toBe(2);
  } finally {
    closeAgain();
  }
});

async function postFailure(transport: Transport, timeoutMs = 10_000) {
  const { connection, registry } = create(transport, undefined, timeoutMs);
  const selection = { connection, scope };
  const stop = registry.mount(commentReviewPost(selection));
  try {
    const publish = commentCommands(selection).publish;
    registry.set(publish, request);
    await expect(readClientAtom(registry, publish)).rejects.toBeDefined();
    return registry.get(commentReviewPost(selection));
  } finally {
    stop();
  }
}

it.each([
  {
    outcome: 'the connection drops',
    transport: () => Promise.reject(new TypeError('Failed to fetch')),
    timeoutMs: undefined,
  },
  {
    outcome: 'the request times out',
    transport: () => new Promise<Response>(() => {}),
    timeoutMs: 200,
  },
  {
    outcome: 'the server fails after GitHub answered',
    transport: () =>
      Promise.resolve(new Response('Internal Server Error', { status: 500 })),
    timeoutMs: undefined,
  },
  ...[
    {
      outcome: 'the worktree is gone',
      status: 404,
      message: 'Worktree not found',
    },
    {
      outcome: 'the project is gone',
      status: 404,
      message: 'Project not found',
    },
    {
      outcome: 'Git inspection hits its limit',
      status: 413,
      message: 'Git inspection exceeds its limit',
    },
  ].map(({ outcome, status, message }) => ({
    outcome: `${outcome}, which the server also checks after posting`,
    transport: () =>
      Promise.resolve(
        Response.json(
          {
            statusCode: status,
            error: status === 404 ? 'Not Found' : 'Payload Too Large',
            message,
          },
          { status },
        ),
      ),
    timeoutMs: undefined,
  })),
])(
  'tells the developer GitHub may have the review when $outcome',
  async ({ transport, timeoutMs }) => {
    expect(await postFailure(transport, timeoutMs)).toEqual({
      pending: false,
      failure: {
        message:
          'GitHub may have received this review. Check the pull request before posting again.',
        showPullRequest: true,
      },
    });
  },
);

it.each([
  {
    refusal: 'Porcelain rejected the pairing before posting',
    statusCode: 401,
    error: 'Unauthorized',
    message: 'Authentication required',
    expected:
      'This computer no longer accepts the saved connections. Pair it again.',
    showPullRequest: false,
  },
  {
    refusal: 'Porcelain could not read the request',
    statusCode: 400,
    error: 'Bad Request',
    message: 'Invalid request',
    expected:
      'Porcelain did not send this review to GitHub because the request was not valid. The summary and each comment can be up to 8,000 characters.',
    showPullRequest: false,
  },
  {
    refusal: 'Porcelain refused the request origin',
    statusCode: 403,
    error: 'Forbidden',
    message: 'The origin https://example.com cannot write here',
    expected:
      'Porcelain did not send this review to GitHub. The origin https://example.com cannot write here.',
    showPullRequest: false,
  },
  {
    refusal: 'the computer has no review route',
    statusCode: 404,
    error: 'Not Found',
    message: `Route POST:/api/worktrees/${scope.worktreeId}/comments/review not found`,
    expected:
      'Porcelain did not send this review to GitHub because this computer does not offer review posting. Update Porcelain there and try again.',
    showPullRequest: false,
  },
  {
    refusal: 'the review is over the body limit',
    statusCode: 413,
    error: 'Payload Too Large',
    message: 'Request body is too large',
    expected:
      'Porcelain did not send this review to GitHub because the review is too large. Shorten some comments and try again.',
    showPullRequest: false,
  },
  {
    refusal: 'GitHub refused the review',
    statusCode: 502,
    error: 'Bad Gateway',
    message:
      'GitHub refused: Validation Failed: line must be part of the diff.',
    showPullRequest: true,
  },
  {
    refusal: 'the pull request moved',
    statusCode: 409,
    error: 'Conflict',
    message:
      'The pull request has new commits since this preview. Review it again before posting.',
    showPullRequest: true,
  },
])(
  'explains the refusal when $refusal',
  async ({ statusCode, error, message, expected, showPullRequest }) => {
    expect(
      (
        await postFailure(() =>
          Promise.resolve(
            Response.json(
              { statusCode, error, message },
              { status: statusCode },
            ),
          ),
        )
      ).failure,
    ).toEqual({ message: expected ?? message, showPullRequest });
  },
);

const lan = 'http://192.168.1.2:4738';
const tailscale = 'https://development.example.ts.net';

function savedConnections(
  routes: {
    lan: 'refused' | 'refuses post' | 'drops post' | 'unreachable';
    tailscale: 'healthy' | 'refused' | 'unreachable';
  },
  alternate = tailscale,
) {
  const posts: string[] = [];
  const routing = createRouteTransport(
    {
      environmentId: 'computer',
      name: '',
      address: lan,
      credential: Redacted.make('lan-secret'),
      alternateRoutes: [
        { address: alternate, credential: Redacted.make('tailnet-secret') },
      ],
    },
    async (url, init) => {
      const state = url.origin === lan ? routes.lan : routes.tailscale;
      if (state === 'unreachable') throw new TypeError('VPN unavailable');
      if (url.pathname === '/api/health')
        return Response.json({ status: 'ok', environmentId: 'computer' });
      if (url.pathname === '/api/environment')
        return Response.json({
          environmentId: 'computer',
          name: 'Development server',
          version: '1.0.0',
          protocol: ENVIRONMENT_PROTOCOL,
        });
      if (state === 'refused') return new Response(null, { status: 401 });
      if (url.pathname === '/api/session')
        return Response.json({
          kind: 'device',
          trusted: false,
          deviceId: '11111111-1111-4111-8111-111111111111',
        });
      if (init?.method === 'POST') {
        posts.push(url.origin);
        if (state === 'drops post') throw new TypeError('Failed to fetch');
        if (state === 'refuses post')
          return Response.json(
            {
              statusCode: 401,
              error: 'Unauthorized',
              message: 'Authentication required',
            },
            { status: 401 },
          );
      }
      return new Response('Internal Server Error', { status: 500 });
    },
  );
  return { routing, posts };
}

it.each([
  {
    outcome: 'LAN refuses the post and Tailscale answers',
    routes: { lan: 'refuses post', tailscale: 'healthy' },
    message:
      'This computer refused the saved LAN connection, but Tailscale still answers. Try again.',
  },
  {
    outcome: 'the first of two LAN connections refuses the post',
    routes: { lan: 'refuses post', tailscale: 'healthy' },
    alternate: 'http://192.168.1.3:4738',
    message:
      'This computer refused the saved LAN (192.168.1.2:4738) connection, but LAN (192.168.1.3:4738) still answers. Try again.',
  },
  {
    outcome: 'LAN refuses the post and Tailscale is unreachable',
    routes: { lan: 'refuses post', tailscale: 'unreachable' },
    message: 'This computer refused the saved LAN connection. Pair it again.',
  },
  {
    outcome: 'LAN refuses the post and Tailscale refuses too',
    routes: { lan: 'refuses post', tailscale: 'refused' },
    message:
      'This computer no longer accepts the saved connections. Pair it again.',
  },
  {
    outcome: 'every saved connection is refused before posting',
    routes: { lan: 'refused', tailscale: 'refused' },
    message:
      'This computer no longer accepts the saved connections. Pair it again.',
  },
] as const)(
  'explains the refused saved connection when $outcome',
  async ({ routes, message, ...rest }) => {
    const { routing, posts } = savedConnections(
      routes,
      'alternate' in rest ? rest.alternate : undefined,
    );
    expect(await postFailure(routing.transport)).toEqual({
      pending: false,
      failure: { message, showPullRequest: false },
    });
    expect(posts).toEqual(routes.lan === 'refuses post' ? [lan] : []);
  },
);

it('sends the next post over Tailscale after LAN refused one', async () => {
  const { routing, posts } = savedConnections({
    lan: 'refuses post',
    tailscale: 'healthy',
  });
  await postFailure(routing.transport);
  await postFailure(routing.transport);
  expect(posts).toEqual([lan, tailscale]);
});

it('repeats that GitHub may have the review after the dialog was closed, until a post succeeds', async () => {
  let lost = true;
  const { connection, registry } = create((_target, init) => {
    if (init?.method !== 'POST') return Promise.resolve(Response.json(preview));
    return lost
      ? Promise.reject(new Error('Reply lost'))
      : Promise.resolve(Response.json({ url: 'https://x.test', view: empty }));
  });
  const preview = {
    kind: 'available' as const,
    pullRequest: {
      ...request.pullRequest,
      url: 'https://github.com/o/r/pull/7',
      title: 'Rename',
    },
    comparison: request.comparison,
    readOid: request.comparison.headOid,
    deciding: 'allowed' as const,
    inline: [
      {
        id: 'first',
        path: 'a.ts',
        side: 'RIGHT' as const,
        line: 1,
        body: 'Please rename this.',
      },
    ],
    general: [],
  };
  const selection = { connection, scope };
  const post = commentReviewPost(selection);
  const commands = commentCommands(selection);
  const kept = keptReview({
    environmentId: 'environment',
    worktreeId: scope.worktreeId,
    pullRequest: request.pullRequest,
  });
  const words = {
    summary: 'Two notes',
    bodies: { first: { from: 'Please rename this.', text: 'Rename this' } },
  };
  registry.set(kept, words);
  const uncertain = {
    message:
      'GitHub may have received this review. Check the pull request before posting again.',
    showPullRequest: true,
  };
  const close = registry.mount(post);
  registry.set(commands.publish, request);
  await expect
    .poll(() => registry.get(post))
    .toEqual({ pending: false, failure: uncertain });
  close();
  const reopened = registry.mount(post);
  registry.set(commands.preview, undefined);
  await readClientAtom(registry, commands.preview);
  expect(registry.get(post)).toEqual({ pending: false, failure: uncertain });
  expect(registry.get(kept)).toEqual(words);
  lost = false;
  registry.set(commands.publish, request);
  await expect
    .poll(() => registry.get(post))
    .toEqual({ pending: false, failure: undefined });
  await expect
    .poll(() => registry.get(kept))
    .toEqual({ summary: '', bodies: {} });
  reopened();
});

it('says when Porcelain did not answer in time, and remembers a post that may have landed', async () => {
  const silent: Transport = () => Effect.runPromise(Effect.never);
  const { connection, registry } = create(silent, undefined, 5);
  const selection = { connection, scope };
  const preview = commentReviewPreview(selection);
  const post = commentReviewPost(selection);
  const stops = [registry.mount(preview), registry.mount(post)];
  registry.set(commentCommands(selection).preview, undefined);
  await expect
    .poll(() => registry.get(preview))
    .toEqual({
      pending: false,
      ready: false,
      unavailable: 'Porcelain did not answer in time. Try again.',
    });
  registry.set(commentCommands(selection).publish, request);
  await expect
    .poll(() => registry.get(post).failure)
    .toMatchObject({ showPullRequest: true });
  const unconfirmed = unconfirmedReview({
    environmentId: 'environment',
    worktreeId: scope.worktreeId,
  });
  expect(registry.get(unconfirmed)).toEqual(['first']);
  for (const stop of stops) stop();
});

const nothingSent = {
  message:
    'Porcelain did not send this review to GitHub because none of this computer’s saved connections could be reached and authorized. Try again.',
  showPullRequest: false,
};

it('says nothing was sent when LAN refused the last post and Tailscale is still offline', async () => {
  const routes: Parameters<typeof savedConnections>[0] = {
    lan: 'refuses post',
    tailscale: 'unreachable',
  };
  const { routing, posts } = savedConnections(routes);
  expect((await postFailure(routing.transport)).failure).toEqual({
    message: 'This computer refused the saved LAN connection. Pair it again.',
    showPullRequest: false,
  });
  routes.lan = 'refused';
  expect((await postFailure(routing.transport)).failure).toEqual(nothingSent);
  expect(posts).toEqual([lan]);
});

it('says nothing was sent when no saved connection answers before posting', async () => {
  const { routing, posts } = savedConnections({
    lan: 'unreachable',
    tailscale: 'unreachable',
  });
  expect((await postFailure(routing.transport)).failure).toEqual(nothingSent);
  expect(posts).toEqual([]);
});

it('tells the developer GitHub may have the review when a saved connection drops the post', async () => {
  const { routing, posts } = savedConnections({
    lan: 'drops post',
    tailscale: 'unreachable',
  });
  expect((await postFailure(routing.transport)).failure).toEqual({
    message:
      'GitHub may have received this review. Check the pull request before posting again.',
    showPullRequest: true,
  });
  expect(posts).toEqual([lan]);
});

it('forgets a refused post once the review step closes, while the dialog that sends it stays open', async () => {
  const { connection, registry } = create(() =>
    Promise.resolve(
      Response.json(
        {
          statusCode: 413,
          error: 'Payload Too Large',
          message: 'Request body is too large',
        },
        { status: 413 },
      ),
    ),
  );
  const selection = { connection, scope };
  const publish = commentCommands(selection).publish;
  const dialog = registry.mount(publish);
  try {
    const review = registry.mount(commentReviewPost(selection));
    registry.set(publish, request);
    await expect(readClientAtom(registry, publish)).rejects.toBeDefined();
    expect(registry.get(commentReviewPost(selection)).failure).toBeDefined();
    review();
    await expect
      .poll(() => registry.getNodes().has(commentReviewPost(selection)))
      .toBe(false);
    const reopened = registry.mount(commentReviewPost(selection));
    expect(registry.get(commentReviewPost(selection))).toEqual({
      pending: false,
      failure: undefined,
    });
    reopened();
  } finally {
    dialog();
  }
});
