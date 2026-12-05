import { Deferred, Effect } from 'effect';
import type { Transport } from '@porcelain/client/transport';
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
  previewCommentReview,
  removeComment,
  saveComment,
} from './comment-actions.ts';
import { commentCommands } from './comments.ts';

const create = clientFixtures();
const scope = { projectId: 'project', worktreeId: '0'.repeat(32) };
const request = {
  pullRequest: { owner: 'o', repo: 'r', number: 7 },
  headOid: 'a'.repeat(40),
  summary: '',
  bodies: { first: 'Please rename this.' },
};
const empty = {
  branch: 'feature',
  headOid: 'a'.repeat(40),
  comments: [],
  markdown: '',
};

it('marks only the comment being deleted as pending, and explains why it stayed', async () => {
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
      .poll(() => registry.get(commentRemoval(first)).pending)
      .toBe(true);
    expect(registry.get(commentRemoval(second))).toEqual({
      pending: false,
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
      headOid: 'a'.repeat(40),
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
    refusal: 'GitHub refused the review',
    statusCode: 502,
    error: 'Bad Gateway',
    message:
      'GitHub did not take this review. Check your sign-in and that the pull request is still open, then try again.',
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

it('forgets a failed post once the review step closes, while the dialog that sends it stays open', async () => {
  const { connection, registry } = create(() =>
    Promise.resolve(new Response('Internal Server Error', { status: 500 })),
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
