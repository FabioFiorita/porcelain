import { Effect, Layer, Schema } from 'effect';
import {
  HttpApi,
  HttpApiBuilder,
  HttpApiEndpoint,
  HttpApiGroup,
} from 'effect/http-api';
import {
  commentOnPullRequestRequestSchema,
  commentOnPullRequestResponseSchema,
  projectPullRequestParamsSchema,
} from '@porcelain/contracts/projects';
import { openHttpApplication } from '@porcelain/server/kit/http';
import { expect, it } from 'vite-plus/test';
import { requestBody } from '../../hooks/request-body.ts';

class LegacyPullRequestsApi extends HttpApi.make('legacy-pull-requests').add(
  HttpApiGroup.make('pullRequests').add(
    HttpApiEndpoint.post(
      'commentOnPullRequest',
      '/api/projects/:projectId/pull-requests/:number/comments',
      {
        disableCodecs: true,
        params: projectPullRequestParamsSchema,
        payload: Schema.Struct({
          body: Schema.String.check(
            Schema.isMinLength(1),
            Schema.isMaxLength(65_536),
            Schema.isPattern(/\S/),
          ),
        }),
        success: commentOnPullRequestResponseSchema,
      },
    ),
  ),
) {}

it('rejects the current comment request at the old HTTP boundary before dispatch', async () => {
  const posted: string[] = [];
  const handlers = HttpApiBuilder.group(
    LegacyPullRequestsApi,
    'pullRequests',
    (group) =>
      group.handle('commentOnPullRequest', ({ payload }) =>
        Effect.sync(() => {
          posted.push(payload.body);
          return {
            url: 'https://github.com/fixture/project/pull/7#issuecomment-1',
          };
        }),
      ),
  );
  const http = await openHttpApplication(
    HttpApiBuilder.layer(LegacyPullRequestsApi).pipe(
      Layer.provide(handlers),
      Layer.provide(requestBody.layer),
    ),
    { kind: 'owner' },
  );
  const path = '/api/projects/project/pull-requests/7/comments';
  try {
    const refused = await http.send({
      method: 'POST',
      path,
      body: Schema.encodeSync(commentOnPullRequestRequestSchema)({
        repository: { owner: 'fixture', repo: 'project' },
        comment: 'New request',
      }),
    });
    expect(refused.status).toBe(400);
    expect(await refused.json()).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Invalid request',
    });
    expect(posted).toEqual([]);

    const accepted = await http.send({
      method: 'POST',
      path,
      body: { body: 'Old request' },
    });
    expect(accepted.status).toBe(200);
    expect(posted).toEqual(['Old request']);
  } finally {
    await http.close();
  }
});
