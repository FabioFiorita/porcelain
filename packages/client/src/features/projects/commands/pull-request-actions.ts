import { Cause, Effect } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';
import type {
  ArchivePullRequestRequest,
  CommentOnPullRequestRequest,
  MergePullRequestRequest,
  PullRequestRerunTarget,
  WorktreeCleanupPlan,
} from '@porcelain/contracts/projects';
import type { RuntimeConnection } from '../../../shared/api/connection.ts';
import {
  commandView,
  settledFailure,
} from '../../../shared/api/command-view.ts';
import type { PullStatus } from '../rules/pull-request-checks.ts';
import {
  mergeFailureMessage,
  pullRequestActionFailure,
} from '../rules/pull-request.ts';
import {
  archiveDescription,
  archiveFailureMessage,
} from '../rules/worktree-actions.ts';
import {
  archivePullRequest,
  commentOnPullRequest,
  mergePullRequest,
  rerunPullRequestChecks,
} from './pull-requests.ts';

type Target = {
  readonly connection: RuntimeConnection;
  readonly projectId: string;
  readonly number: number;
};

export type PullRequestNotice = {
  readonly title: string;
  readonly description?: string | undefined;
  readonly type: 'success' | 'error';
};

export type PullRequestActionState = {
  readonly pending: boolean;
  readonly failure: string | undefined;
};

const key = ({ connection, projectId, number }: Target): Target => ({
  connection,
  projectId,
  number,
});

const actionState =
  (message: (error: unknown) => string) =>
  (
    result: AsyncResult.AsyncResult<unknown, unknown>,
  ): PullRequestActionState => ({
    pending: result.waiting,
    failure: settledFailure(result, message),
  });

export const pullRequestMerge = Atom.family((target: Target) =>
  commandView(mergePullRequest(key(target)), actionState(mergeFailureMessage)),
);

export const pullRequestComment = Atom.family((target: Target) =>
  commandView(
    commentOnPullRequest(key(target)),
    actionState(pullRequestActionFailure),
  ),
);

export const pullRequestRerun = Atom.family((target: Target) =>
  commandView(
    rerunPullRequestChecks(key(target)),
    actionState(pullRequestActionFailure),
  ),
);

export const submitPullRequestMerge = Atom.family((target: Target) =>
  Atom.fn(
    Effect.fnUntraced(function* (
      payload: MergePullRequestRequest,
      get: Atom.FnContext,
    ) {
      yield* get.setResult(mergePullRequest(key(target)), payload);
      return {
        title: `Merged #${target.number}`,
        type: 'success',
      } satisfies PullRequestNotice;
    }),
  ),
);

export const submitPullRequestComment = Atom.family((target: Target) =>
  Atom.fn(
    Effect.fnUntraced(function* (
      payload: CommentOnPullRequestRequest,
      get: Atom.FnContext,
    ) {
      yield* get.setResult(commentOnPullRequest(key(target)), payload);
      return {
        title: `Commented on #${target.number}`,
        type: 'success',
      } satisfies PullRequestNotice;
    }),
  ),
);

export const rerunPullRequestJobs = Atom.family((target: Target) =>
  Atom.fn(
    (
      request: {
        readonly status: PullStatus;
        readonly target: PullRequestRerunTarget;
        readonly keys: readonly string[];
      },
      get,
    ) =>
      get
        .setResult(rerunPullRequestChecks(key(target)), {
          payload: {
            confirmed: {
              repository: request.status.repository,
              headSha: request.status.headSha,
            },
            target: request.target,
          },
          reruns: request.keys.map((rerun) => ({
            key: rerun,
            jobId: request.status.checks.find((check) => check.key === rerun)
              ?.jobId,
          })),
        })
        .pipe(
          Effect.matchCause({
            onSuccess: (): PullRequestNotice | undefined => undefined,
            onFailure: (cause): PullRequestNotice | undefined =>
              Cause.hasInterruptsOnly(cause)
                ? undefined
                : {
                    title: 'Re-run refused',
                    description: pullRequestActionFailure(Cause.squash(cause)),
                    type: 'error',
                  },
          }),
        ),
  ),
);

export type PullRequestArchive = {
  readonly pending: boolean;
  readonly repository: ArchivePullRequestRequest['repository'] | undefined;
  readonly plan: WorktreeCleanupPlan | undefined;
  readonly risky: boolean;
  readonly description: string | undefined;
  readonly failure: string | undefined;
};

export const pullRequestArchive = Atom.family((target: Target) =>
  commandView(archivePullRequest(key(target)), (result): PullRequestArchive => {
    const answer = AsyncResult.isSuccess(result) ? result.value : undefined;
    const plan = answer && !answer.archived ? answer.plan : undefined;
    const failure = AsyncResult.isFailure(result)
      ? archiveFailureMessage(Cause.squash(result.cause))
      : undefined;
    return {
      pending: result.waiting,
      plan,
      repository: answer?.repository,
      risky: Boolean(plan && (plan.dirty || plan.unpushed)),
      description: answer
        ? archiveDescription(answer.plan)
        : failure && 'Archiving could not be completed.',
      failure,
    };
  }),
);
