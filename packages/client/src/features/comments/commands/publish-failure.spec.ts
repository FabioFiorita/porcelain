import {
  createWorktreeConnection,
  type Transport,
} from '@porcelain/client/transport';
import { Effect, Layer } from 'effect';
import { AsyncResult, AtomRegistry } from 'effect/reactivity';
import { expect, it, onTestFinished } from 'vite-plus/test';
import {
  clientFixtures,
  readClientAtom,
} from '../../../../spec/kit/client-fixture.ts';
import { commandBinding } from '../../../shared/api/command-binding.ts';
import { readProjectPullRequest } from '../../projects/queries/pull-requests.ts';
import { commentCommands, postReviewFailure } from './comments.ts';

const scope = { projectId: 'project', worktreeId: '0'.repeat(32) };
const request = {
  pullRequest: { owner: 'o', repo: 'r', number: 7 },
  headOid: 'a'.repeat(40),
  summary: '',
  bodies: { first: 'Please rename this.' },
};
const create = clientFixtures();

it('rereads an open pull request when the response to an accepted review is lost', async () => {
  let writes = 0;
  const url = 'https://github.com/o/r/pull/7';
  const time = '2026-11-29T10:00:00Z';
  const { connection, registry } = create((path, init) => {
    if (init?.method === 'POST') {
      expect(path).toBe(`/api/worktrees/${scope.worktreeId}/comments/review`);
      writes += 1;
      return Promise.reject(new TypeError('Failed to fetch'));
    }
    expect(path).toBe('/api/projects/project/pull-requests/7');
    return Promise.resolve(
      Response.json({
        kind: 'available',
        account: 'fixture',
        pullRequest: {
          number: 7,
          repository: { owner: 'o', repo: 'r' },
          title: 'Review this change',
          url,
          state: 'open',
          draft: false,
          headBranch: 'feature',
          baseBranch: 'main',
          updatedAt: time,
          headSha: 'a'.repeat(40),
          mergeable: 'MERGEABLE',
          description: '',
          labels: [],
          checks: [],
          checksTruncated: false,
          timeline: writes
            ? [
                {
                  kind: 'review',
                  id: '1',
                  url: `${url}#pullrequestreview-1`,
                  time,
                  body: 'Please rename this.',
                },
              ]
            : [],
          truncated: false,
        },
      }),
    );
  });
  const document = readProjectPullRequest({
    connection,
    projectId: scope.projectId,
    number: 7,
  });
  const publish = commentCommands({ connection, scope }).publish;
  onTestFinished(registry.mount(document));
  expect(await readClientAtom(registry, document)).toMatchObject({
    pullRequest: { timeline: [] },
  });
  registry.set(publish, request);
  await expect(readClientAtom(registry, publish)).rejects.toThrow(
    'Could not reach Porcelain.',
  );
  await expect
    .poll(() => registry.get(document))
    .toMatchObject({
      value: { pullRequest: { timeline: [{ body: 'Please rename this.' }] } },
    });
  expect(writes).toBe(1);
});

async function postFailure(transport: Transport, timeoutMs = 10_000) {
  const lifetime = createWorktreeConnection(
    { environmentId: 'environment', timeoutMs, transport },
    undefined,
    Layer.empty,
  );
  onTestFinished(lifetime.close);
  const registry = AtomRegistry.make();
  const publish = commentCommands({
    connection: lifetime.connection,
    scope,
  }).publish;
  const post = commandBinding([
    AsyncResult.initial(),
    (input: typeof request) => {
      registry.set(publish, input);
      return Effect.runPromise(
        Effect.exit(
          AtomRegistry.getResult(registry, publish, { suspendOnWaiting: true }),
        ),
      );
    },
  ]);
  const error = await post.run(request).then(
    () => undefined,
    (failure: unknown) => failure,
  );
  expect(error).toBeDefined();
  return postReviewFailure(error);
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
      message:
        'GitHub may have received this review. Check the pull request before posting again.',
      showPullRequest: true,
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
      await postFailure(() =>
        Promise.resolve(
          Response.json({ statusCode, error, message }, { status: statusCode }),
        ),
      ),
    ).toEqual({ message: expected ?? message, showPullRequest });
  },
);
