import { expect, it } from 'vite-plus/test';
import {
  clientFixtures,
  readClientAtom,
} from '../../../../spec/kit/client-fixture.ts';
import { readProjectPullRequest } from '../queries/pull-requests.ts';
import { commentOnPullRequest } from './pull-requests.ts';

const create = clientFixtures();
const path = '/api/projects/project/pull-requests/7';
const body = 'Check the release notes.';
const url = 'https://github.com/fixture/project/pull/7';
const payload = {
  repository: { owner: 'fixture', repo: 'project' },
  comment: body,
};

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
                kind: 'comment',
                id: '1',
                url: `${url}#issuecomment-1`,
                time: '2026-11-25T10:00:00Z',
                body,
              },
            ]
          : [],
        truncated: false,
      },
    });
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
