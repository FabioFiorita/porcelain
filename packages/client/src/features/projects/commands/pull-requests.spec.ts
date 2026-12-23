import { expect, it } from 'vite-plus/test';
import {
  clientFixtures,
  readClientAtom,
} from '../../../../spec/kit/client-fixture.ts';
import { commentCommands } from '../../comments/commands/comments.ts';
import {
  pullRequestPage,
  readProjectPullRequest,
} from '../queries/pull-requests.ts';
import { pullRequestCommentDraft } from '../store/pull-request-comment-draft.ts';
import { commentOnPullRequest } from './pull-requests.ts';

const create = clientFixtures();
const path = '/api/projects/project/pull-requests/7';
const body = 'Check the release notes.';
const url = 'https://github.com/fixture/project/pull/7';
const payload = {
  repository: { owner: 'fixture', repo: 'project' },
  comment: body,
};

function pullRequestResponse(kind: 'comment' | 'review', posted: boolean) {
  return Response.json({
    kind: 'available',
    account: 'fixture',
    pullRequest: {
      number: 7,
      repository: payload.repository,
      title: 'Release notes',
      url,
      state: 'open',
      draft: false,
      headBranch: 'feature',
      baseBranch: 'main',
      updatedAt: '2026-11-25T10:00:00Z',
      headSha: 'a'.repeat(40),
      mergeable: 'MERGEABLE',
      description: '',
      labels: [],
      checks: [],
      checksTruncated: false,
      timeline: posted
        ? [
            {
              kind,
              id: '1',
              url:
                kind === 'comment'
                  ? `${url}#issuecomment-1`
                  : `${url}#pullrequestreview-1`,
              time: '2026-11-25T10:00:00Z',
              body,
            },
          ]
        : [],
      olderConversation: false,
      truncated: false,
    },
  });
}

it('shows a comment after the server loses the response to the accepted write', async () => {
  let posted = false;
  let sent: unknown;
  const { connection, registry } = create(async (target, init) => {
    if (target === `${path}/comments` && init?.method === 'POST') {
      sent = await new Response(init.body).json();
      posted = true;
      return Response.json(
        {
          statusCode: 409,
          error: 'Conflict',
          message:
            'GitHub may have received this comment. Check the conversation before posting again.',
        },
        { status: 409 },
      );
    }
    expect(target).toBe(path);
    return pullRequestResponse('comment', posted);
  });
  const input = { connection, projectId: 'project', number: 7 };
  const document = readProjectPullRequest(input);
  const command = commentOnPullRequest(input);
  const stop = registry.mount(document);
  try {
    expect(await readClientAtom(registry, document)).toMatchObject({
      pullRequest: { timeline: [] },
    });
    registry.set(command, payload);
    await expect(readClientAtom(registry, command)).rejects.toThrow(
      'GitHub may have received this comment. Check the conversation before posting again.',
    );
    expect(sent).toEqual(payload);
    await expect
      .poll(() => registry.get(document))
      .toMatchObject({
        value: { pullRequest: { timeline: [{ body }] } },
      });
  } finally {
    stop();
  }
});

it.each(['received', 'lost', 'lost and the refresh fails'])(
  'refreshes an accepted review when the reply is %s',
  async (reply) => {
    const headOid = 'a'.repeat(40);
    const worktreeId = '0'.repeat(32);
    const scope = { projectId: 'project', worktreeId };
    let writes = 0;
    let reads = 0;
    const { connection, registry } = create((target, init) => {
      if (
        target === `/api/worktrees/${worktreeId}/comments/review` &&
        init?.method === 'POST'
      ) {
        writes += 1;
        if (reply !== 'received')
          return Promise.reject(new Error('Reply lost'));
        return Promise.resolve(
          Response.json({
            url: `${url}#pullrequestreview-1`,
            view: { branch: 'feature', headOid, comments: [], markdown: '' },
          }),
        );
      }
      expect(target).toBe(path);
      reads += 1;
      if (writes > 0 && reply === 'lost and the refresh fails')
        return Promise.reject(new Error('Refresh unavailable'));
      return Promise.resolve(pullRequestResponse('review', writes > 0));
    });
    const document = readProjectPullRequest({
      connection,
      projectId: 'project',
      number: 7,
    });
    const publish = commentCommands({ connection, scope }).publish;
    const stop = registry.mount(document);
    try {
      expect(await readClientAtom(registry, document)).toMatchObject({
        pullRequest: { timeline: [] },
      });
      expect(reads).toBe(1);
      registry.set(publish, {
        pullRequest: { ...payload.repository, number: 7 },
        comparison: { headOid, baseRef: 'main', mergeBaseOid: 'b'.repeat(40) },
        verdict: 'comment',
        summary: '',
        bodies: { draft: body },
      });
      if (reply !== 'received')
        await expect(readClientAtom(registry, publish)).rejects.toThrow(
          'Could not reach Porcelain',
        );
      else
        await expect(readClientAtom(registry, publish)).resolves.toMatchObject({
          url: `${url}#pullrequestreview-1`,
        });
      await expect
        .poll(() => registry.get(document))
        .toMatchObject(
          reply === 'lost and the refresh fails'
            ? { _tag: 'Failure', waiting: false }
            : {
                value: {
                  pullRequest: { timeline: [{ kind: 'review', body }] },
                },
              },
        );
      expect(writes).toBe(1);
      expect(reads).toBe(2);
    } finally {
      stop();
    }
  },
);

it('preserves the validation error returned by the comment endpoint', async () => {
  const { connection, registry } = create(() =>
    Promise.resolve(
      Response.json(
        { statusCode: 400, error: 'Bad Request', message: 'Invalid request' },
        { status: 400 },
      ),
    ),
  );
  const command = commentOnPullRequest({
    connection,
    projectId: 'project',
    number: 7,
  });
  registry.set(command, payload);
  await expect(readClientAtom(registry, command)).rejects.toThrow(
    'Invalid request',
  );
});

it('keeps showing the pull request while GitHub cannot be read again', async () => {
  let answer = () => pullRequestResponse('comment', true);
  const { connection, registry } = create(() => Promise.resolve(answer()));
  const input = { connection, projectId: 'project', number: 7 };
  const page = pullRequestPage(input);
  const stop = registry.mount(page);
  const again = (next: () => Response) => {
    answer = next;
    registry.refresh(readProjectPullRequest(input));
  };
  try {
    await expect
      .poll(() => registry.get(page))
      .toMatchObject({ pull: { number: 7 }, problem: undefined });
    again(() => Response.json({ kind: 'unavailable', reason: 'offline' }));
    await expect
      .poll(() => registry.get(page))
      .toMatchObject({ pull: { number: 7 }, problem: 'offline' });
    again(() => Response.json({ message: 'Broken' }, { status: 500 }));
    await expect
      .poll(() => registry.get(page))
      .toMatchObject({ pull: { number: 7 }, problem: 'failed' });
    again(() => pullRequestResponse('comment', false));
    await expect
      .poll(() => registry.get(page))
      .toMatchObject({ pull: { timeline: [] }, problem: undefined });
  } finally {
    stop();
  }
});

it('keeps a refused comment draft and clears it only once posted', async () => {
  let refuse = true;
  const { connection, registry } = create(() =>
    Promise.resolve(
      refuse
        ? Response.json(
            { statusCode: 409, error: 'Conflict', message: 'Refused' },
            { status: 409 },
          )
        : Response.json({ url }),
    ),
  );
  const input = { connection, projectId: 'project', number: 7 };
  const draft = pullRequestCommentDraft({
    environmentId: 'environment',
    projectId: 'project',
    number: 7,
  });
  const command = commentOnPullRequest(input);
  registry.set(draft, { repository: payload.repository, body });
  registry.set(command, payload);
  await expect(readClientAtom(registry, command)).rejects.toThrow('Refused');
  expect(registry.get(draft)?.body).toBe(body);
  refuse = false;
  registry.set(command, payload);
  await expect.poll(() => registry.get(draft)).toBeUndefined();
});
