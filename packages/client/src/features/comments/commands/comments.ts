import { Cause, Effect } from 'effect';
import { Atom, Reactivity } from 'effect/reactivity';
import {
  MAX_COMMENT_LENGTH,
  type PublishReviewRequest,
} from '@porcelain/contracts/comments';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { requestApi } from '../../../shared/api/client.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import { queryKeys } from '../../../shared/api/query-keys.ts';
import {
  isUnauthorizedRequest,
  RequestError,
  SAVED_CONNECTION_REJECTED,
} from '../../../shared/api/request-error.ts';
import { ConnectionError } from '../../../shared/api/connection-error.ts';
import { commentFailureText } from '../rules/comments.ts';
import { keptReview, unconfirmedReview } from '../store/review-writing.ts';

export const REVIEW_MAY_HAVE_POSTED =
  'GitHub may have received this review. Check the pull request before posting again.';

const NOT_SENT = 'Porcelain did not send this review to GitHub';

function refusedBeforeSending(error: RequestError): string | undefined {
  switch (error.status) {
    case 400:
      return `${NOT_SENT} because the request was not valid. The summary and each comment can be up to ${MAX_COMMENT_LENGTH.toLocaleString('en-US')} characters.`;
    case 403:
      return `${NOT_SENT}. ${/[.!?]$/.test(error.message) ? error.message : `${error.message}.`}`;
    case 404:
      return `${NOT_SENT} because this computer does not offer review posting. Update Porcelain there and try again.`;
    case 413:
      return `${NOT_SENT} because the review is too large. Shorten some comments and try again.`;
    default:
      return undefined;
  }
}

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
  const refused =
    error instanceof RequestError ? refusedBeforeSending(error) : undefined;
  if (refused !== undefined)
    return { message: refused, showPullRequest: false };
  if (error instanceof ConnectionError && error.sent === false)
    return {
      message: `${NOT_SENT} because none of this computer’s saved connections could be reached and authorized. Try again.`,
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

export const reviewKey = ({ connection, scope }: WorktreeSelection) => ({
  environmentId: connection.environmentId,
  worktreeId: scope.worktreeId,
});

const previewReview = Atom.family((selection: WorktreeSelection) => {
  const { connection, scope } = selection;
  const worktreeId = scope.worktreeId;
  const key = reviewKey(selection);
  return clientRuntime(connection).fn(
    Effect.fn('Comments.preview')(function* (_: void, get: Atom.FnContext) {
      const answer = yield* requestApi(connection, (api) =>
        api.comments.previewCommentReview({ params: { worktreeId } }),
      );
      if (answer.kind === 'available') {
        const open = new Set(
          [...answer.inline, ...answer.general].map(({ id }) => id),
        );
        get.set(
          unconfirmedReview(key),
          get(unconfirmedReview(key)).filter((id) => open.has(id)),
        );
      }
      return answer;
    }),
  );
});

const publishReview = Atom.family((selection: WorktreeSelection) => {
  const { connection, scope } = selection;
  const worktreeId = scope.worktreeId;
  const key = reviewKey(selection);
  const commentsKey = queryKeys.reviewSurface(connection.environmentId, scope, [
    'comments',
  ]);
  return clientRuntime(connection).fn(
    Effect.fn('Comments.publish')(function* (
      payload: PublishReviewRequest,
      get: Atom.FnContext,
    ) {
      const answer = yield* requestApi(connection, (api) =>
        api.comments.publishCommentReview({
          params: { worktreeId },
          payload,
        }),
      ).pipe(
        Effect.tap(() => Reactivity.invalidate([commentsKey])),
        Effect.tapCause((cause) =>
          Effect.sync(() =>
            get.set(
              unconfirmedReview(key),
              postReviewFailure(Cause.squash(cause)).message ===
                REVIEW_MAY_HAVE_POSTED
                ? Object.keys(payload.bodies)
                : [],
            ),
          ),
        ),
        Effect.ensuring(
          Reactivity.invalidate([
            queryKeys.projectPullRequests(
              connection.environmentId,
              scope.projectId,
            ),
          ]),
        ),
      );
      get.set(
        keptReview({ ...key, pullRequest: payload.pullRequest }),
        undefined,
      );
      get.set(unconfirmedReview(key), []);
      return answer;
    }),
  );
});

export const commentCommands = (selection: WorktreeSelection) => ({
  preview: previewReview(selection),
  publish: publishReview(selection),
});
