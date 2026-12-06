import { Effect } from 'effect';
import { Atom, Reactivity } from 'effect/reactivity';
import type { PublishReviewRequest } from '@porcelain/contracts/comments';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { requestApi } from '../../../shared/api/client.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import { queryKeys } from '../../../shared/api/query-keys.ts';
import {
  isUnauthorizedRequest,
  SAVED_CONNECTION_REJECTED,
} from '../../../shared/api/request-error.ts';
import { commentFailureText } from '../rules/comments.ts';

const REVIEW_MAY_HAVE_POSTED =
  'GitHub may have received this review. Check the pull request before posting again.';

const DEFINITE_POST_FAILURES: ReadonlySet<string> = new Set([
  'ReviewChangedError',
  'PullRequestReviewFailedError',
]);

export function postReviewFailure(error: unknown): {
  message: string;
  showPullRequest: boolean;
} {
  if (isUnauthorizedRequest(error))
    return {
      message: error.refusedConnection
        ? error.message
        : SAVED_CONNECTION_REJECTED,
      showPullRequest: false,
    };
  const definite =
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    typeof error.name === 'string' &&
    DEFINITE_POST_FAILURES.has(error.name);
  return {
    message: definite
      ? commentFailureText(error, REVIEW_MAY_HAVE_POSTED)
      : REVIEW_MAY_HAVE_POSTED,
    showPullRequest: true,
  };
}

export const commentCommands = Atom.family(
  ({ connection, scope }: WorktreeSelection) => {
    const runtime = clientRuntime(connection);
    const worktreeId = scope.worktreeId;
    const commentsKey = queryKeys.reviewSurface(
      connection.environmentId,
      scope,
      ['comments'],
    );
    return {
      preview: runtime.fn(
        Effect.fn('Comments.preview')(function* () {
          return yield* requestApi(connection, (api) =>
            api.comments.previewCommentReview({ params: { worktreeId } }),
          );
        }),
      ),
      publish: runtime.fn(
        Effect.fn('Comments.publish')(function* (
          payload: PublishReviewRequest,
        ) {
          const answer = yield* requestApi(connection, (api) =>
            api.comments.publishCommentReview({
              params: { worktreeId },
              payload,
            }),
          );
          yield* Reactivity.invalidate([
            commentsKey,
            queryKeys.projectPullRequests(
              connection.environmentId,
              scope.projectId,
            ),
          ]);
          return answer;
        }),
      ),
    };
  },
);
