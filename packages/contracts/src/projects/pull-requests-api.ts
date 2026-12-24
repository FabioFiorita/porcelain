import {
  archivePullRequestResponseSchema,
  openPullRequestWorktreeResponseSchema,
} from '@porcelain/projects/models';
import {
  PullRequestMergeRefusedError,
  PullRequestActionRefusedError,
} from '@porcelain/reviews/errors';
import { HttpApiEndpoint, HttpApiGroup } from 'effect/http-api';
import { WorktreeNotFoundError } from '@porcelain/kernel/errors';
import { porcelainApi } from '../shared/http-api.ts';
import { PairedRequest } from '../shared/http-caller.ts';
import { httpFailure } from '../shared/http-failure.ts';
import {
  ProjectNotFoundError,
  BranchArchiveRefusedError,
  PullRequestWorktreeRefusedError,
} from '@porcelain/projects/errors';
import {
  archivePullRequestRequestSchema,
  projectParamsSchema,
  projectPullRequestParamsSchema,
  listPullRequestsResponseSchema,
  githubAccountResultSchema,
  setGitHubAccountRequestSchema,
  readPullRequestResponseSchema,
  readPullChecksResponseSchema,
  mergePullRequestRequestSchema,
  mergePullRequestResponseSchema,
  readPullStatusResponseSchema,
  projectPullJobParamsSchema,
  readCheckLogQuerySchema,
  readCheckLogResponseSchema,
  listPullArtifactsResponseSchema,
  projectPullArtifactParamsSchema,
  readPullArtifactResponseSchema,
  rerunPullChecksRequestSchema,
  rerunPullChecksResponseSchema,
  commentOnPullRequestRequestSchema,
  commentOnPullRequestResponseSchema,
} from './pull-requests.ts';

export class PullRequestsApi extends porcelainApi.add(
  HttpApiGroup.make('pullRequests')
    .add(
      HttpApiEndpoint.get(
        'listProjectPullRequests',
        '/api/projects/:projectId/pull-requests',
        {
          disableCodecs: true,
          params: projectParamsSchema,
          success: listPullRequestsResponseSchema,
          error: [httpFailure(ProjectNotFoundError, 'NotFound')],
        },
      ),
      HttpApiEndpoint.get(
        'readProjectGitHubAccount',
        '/api/projects/:projectId/github-account',
        {
          disableCodecs: true,
          params: projectParamsSchema,
          success: githubAccountResultSchema,
          error: [httpFailure(ProjectNotFoundError, 'NotFound')],
        },
      ),
      HttpApiEndpoint.put(
        'setProjectGitHubAccount',
        '/api/projects/:projectId/github-account',
        {
          disableCodecs: true,
          params: projectParamsSchema,
          payload: setGitHubAccountRequestSchema,
          success: githubAccountResultSchema,
          error: [httpFailure(ProjectNotFoundError, 'NotFound')],
        },
      ),
      HttpApiEndpoint.get(
        'readProjectPullRequest',
        '/api/projects/:projectId/pull-requests/:number',
        {
          disableCodecs: true,
          params: projectPullRequestParamsSchema,
          success: readPullRequestResponseSchema,
          error: [httpFailure(ProjectNotFoundError, 'NotFound')],
        },
      ),
      HttpApiEndpoint.get(
        'readProjectPullChecks',
        '/api/projects/:projectId/pull-requests/:number/checks',
        {
          disableCodecs: true,
          params: projectPullRequestParamsSchema,
          success: readPullChecksResponseSchema,
          error: [httpFailure(ProjectNotFoundError, 'NotFound')],
        },
      ),
      HttpApiEndpoint.post(
        'archivePullRequest',
        '/api/projects/:projectId/pull-requests/:number/archive',
        {
          disableCodecs: true,
          params: projectPullRequestParamsSchema,
          payload: archivePullRequestRequestSchema,
          success: archivePullRequestResponseSchema,
          error: [
            httpFailure(ProjectNotFoundError, 'NotFound'),
            httpFailure(BranchArchiveRefusedError, 'Conflict', {
              message: { fromError: true },
            }),
          ],
        },
      ),
      HttpApiEndpoint.post(
        'openPullRequestWorktree',
        '/api/projects/:projectId/pull-requests/:number/worktree',
        {
          disableCodecs: true,
          params: projectPullRequestParamsSchema,
          success: openPullRequestWorktreeResponseSchema,
          error: [
            httpFailure(ProjectNotFoundError, 'NotFound'),
            httpFailure(WorktreeNotFoundError, 'NotFound'),
            httpFailure(PullRequestWorktreeRefusedError, 'Conflict', {
              message: { fromError: true },
            }),
          ],
        },
      ),
      HttpApiEndpoint.post(
        'mergePullRequest',
        '/api/projects/:projectId/pull-requests/:number/merge',
        {
          disableCodecs: true,
          params: projectPullRequestParamsSchema,
          payload: mergePullRequestRequestSchema,
          success: mergePullRequestResponseSchema,
          error: [
            httpFailure(ProjectNotFoundError, 'NotFound'),
            httpFailure(PullRequestMergeRefusedError, 'Conflict', {
              message: { fromError: true },
            }),
          ],
        },
      ),
      HttpApiEndpoint.get(
        'readProjectPullStatus',
        '/api/projects/:projectId/pull-requests/:number/status',
        {
          disableCodecs: true,
          params: projectPullRequestParamsSchema,
          success: readPullStatusResponseSchema,
          error: [httpFailure(ProjectNotFoundError, 'NotFound')],
        },
      ),
      HttpApiEndpoint.get(
        'readProjectCheckLog',
        '/api/projects/:projectId/pull-requests/:number/jobs/:jobId/log',
        {
          disableCodecs: true,
          params: projectPullJobParamsSchema,
          query: readCheckLogQuerySchema.fields,
          success: readCheckLogResponseSchema,
          error: [httpFailure(ProjectNotFoundError, 'NotFound')],
        },
      ),
      HttpApiEndpoint.get(
        'listProjectPullArtifacts',
        '/api/projects/:projectId/pull-requests/:number/artifacts',
        {
          disableCodecs: true,
          params: projectPullRequestParamsSchema,
          success: listPullArtifactsResponseSchema,
          error: [httpFailure(ProjectNotFoundError, 'NotFound')],
        },
      ),
      HttpApiEndpoint.get(
        'readProjectPullArtifact',
        '/api/projects/:projectId/pull-requests/:number/artifacts/:artifact',
        {
          disableCodecs: true,
          params: projectPullArtifactParamsSchema,
          success: readPullArtifactResponseSchema,
          error: [httpFailure(ProjectNotFoundError, 'NotFound')],
        },
      ),
      HttpApiEndpoint.post(
        'rerunPullRequestChecks',
        '/api/projects/:projectId/pull-requests/:number/rerun',
        {
          disableCodecs: true,
          params: projectPullRequestParamsSchema,
          payload: rerunPullChecksRequestSchema,
          success: rerunPullChecksResponseSchema,
          error: [
            httpFailure(ProjectNotFoundError, 'NotFound'),
            httpFailure(PullRequestActionRefusedError, 'Conflict', {
              message: { fromError: true },
            }),
          ],
        },
      ),
      HttpApiEndpoint.post(
        'commentOnPullRequest',
        '/api/projects/:projectId/pull-requests/:number/comments',
        {
          disableCodecs: true,
          params: projectPullRequestParamsSchema,
          payload: commentOnPullRequestRequestSchema,
          success: commentOnPullRequestResponseSchema,
          error: [
            httpFailure(ProjectNotFoundError, 'NotFound'),
            httpFailure(PullRequestActionRefusedError, 'Conflict', {
              message: { fromError: true },
            }),
          ],
        },
      ),
    )
    .middleware(PairedRequest),
) {}
