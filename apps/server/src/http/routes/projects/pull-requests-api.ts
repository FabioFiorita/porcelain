import { PullRequestsApi } from '@porcelain/contracts/projects';
import { HttpApiBuilder } from 'effect/http-api';
import { Effect, Layer } from 'effect';
import { handlerAudit } from '../../diagnostics.ts';
import { requestBody } from '../../hooks/request-body.ts';
import { ReadProjectPullRequestUseCase } from '../../../use-cases/projects/read-project-pull-request.ts';
import { ReadProjectPullChecksUseCase } from '../../../use-cases/projects/read-project-pull-checks.ts';
import { ArchivePullRequestUseCase } from '../../../use-cases/projects/archive-pull-request.ts';
import { OpenPullRequestWorktreeUseCase } from '../../../use-cases/projects/open-pull-request-worktree.ts';
import { MergePullRequestUseCase } from '../../../use-cases/projects/merge-pull-request.ts';
import { ReadProjectPullStatusUseCase } from '../../../use-cases/projects/read-project-pull-status.ts';
import { ReadProjectCheckLogUseCase } from '../../../use-cases/projects/read-project-check-log.ts';
import { ListProjectPullArtifactsUseCase } from '../../../use-cases/projects/list-project-pull-artifacts.ts';
import { ReadProjectPullArtifactUseCase } from '../../../use-cases/projects/read-project-pull-artifact.ts';
import { RerunPullRequestChecksUseCase } from '../../../use-cases/projects/rerun-pull-request-checks.ts';
import { CommentOnPullRequestUseCase } from '../../../use-cases/projects/comment-on-pull-request.ts';
import { ReadProjectGitHubAccountUseCase } from '../../../use-cases/reviews/read-project-github-account.ts';
import { ListProjectPullRequestsUseCase } from '../../../use-cases/reviews/list-project-pull-requests.ts';
const handlers = HttpApiBuilder.group(
  PullRequestsApi,
  'pullRequests',
  Effect.fnUntraced(function* (handlers) {
    const readProjectPullRequest = yield* ReadProjectPullRequestUseCase;
    const readProjectPullChecks = yield* ReadProjectPullChecksUseCase;
    const archivePullRequest = yield* ArchivePullRequestUseCase;
    const openPullRequestWorktree = yield* OpenPullRequestWorktreeUseCase;
    const mergePullRequest = yield* MergePullRequestUseCase;
    const readProjectPullStatus = yield* ReadProjectPullStatusUseCase;
    const readProjectCheckLog = yield* ReadProjectCheckLogUseCase;
    const listProjectPullArtifacts = yield* ListProjectPullArtifactsUseCase;
    const readProjectPullArtifact = yield* ReadProjectPullArtifactUseCase;
    const rerunPullRequestChecks = yield* RerunPullRequestChecksUseCase;
    const commentOnPullRequest = yield* CommentOnPullRequestUseCase;
    const listProjectPullRequests = yield* ListProjectPullRequestsUseCase;
    const readProjectGitHubAccount = yield* ReadProjectGitHubAccountUseCase;
    return handlers
      .handle('readProjectPullRequest', ({ params }) =>
        readProjectPullRequest.execute(params),
      )
      .handle('readProjectPullChecks', ({ params }) =>
        readProjectPullChecks.execute(params),
      )
      .handle('archivePullRequest', ({ params, payload }) =>
        archivePullRequest.execute({ ...params, ...payload }),
      )
      .handle('openPullRequestWorktree', ({ params }) =>
        openPullRequestWorktree.execute(params),
      )
      .handle('mergePullRequest', ({ params, payload }) =>
        mergePullRequest.execute({ ...params, ...payload }),
      )
      .handle('readProjectPullStatus', ({ params }) =>
        readProjectPullStatus.execute(params),
      )
      .handle('readProjectCheckLog', ({ params, query }) =>
        readProjectCheckLog.execute({ ...params, ...query }),
      )
      .handle('listProjectPullArtifacts', ({ params }) =>
        listProjectPullArtifacts.execute(params),
      )
      .handle('readProjectPullArtifact', ({ params }) =>
        readProjectPullArtifact.execute(params),
      )
      .handle('rerunPullRequestChecks', ({ params, payload }) =>
        rerunPullRequestChecks.execute({ ...params, ...payload }),
      )
      .handle('commentOnPullRequest', ({ params, payload }) =>
        commentOnPullRequest.execute({ ...params, ...payload }),
      )
      .handle('listProjectPullRequests', ({ params }) =>
        listProjectPullRequests.execute(params),
      )
      .handle('readProjectGitHubAccount', ({ params }) =>
        readProjectGitHubAccount.execute(params),
      )
      .handle('setProjectGitHubAccount', ({ params, payload }) =>
        readProjectGitHubAccount.execute({
          ...params,
          override: { account: payload.account },
        }),
      );
  }),
);

export const pullRequestsRoutes = HttpApiBuilder.layer(PullRequestsApi).pipe(
  Layer.provide(handlers),
  Layer.provide(handlerAudit.layer),
  Layer.provide(requestBody.layer),
);
