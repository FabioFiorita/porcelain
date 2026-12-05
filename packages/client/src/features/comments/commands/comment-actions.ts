import { Effect } from 'effect';
import { AsyncResult, Atom, Reactivity } from 'effect/reactivity';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { requestApi } from '../../../shared/api/client.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import {
  commandView,
  settledFailure,
} from '../../../shared/api/command-view.ts';
import { queryKeys } from '../../../shared/api/query-keys.ts';
import {
  commentFailureText,
  reviewUnavailableText,
} from '../rules/comments.ts';
import { commentSelection } from '../queries/comments.ts';
import { commentCommands, postReviewFailure } from './comments.ts';

type CommentTarget = WorktreeSelection & { readonly commentId: string };

export type CommentRemoval = {
  readonly pending: boolean;
  readonly failure: string | undefined;
};

export type CommentReviewPreview = {
  readonly pending: boolean;
  readonly unavailable: string | undefined;
};

export type CommentReviewPost = {
  readonly pending: boolean;
  readonly failure: ReturnType<typeof postReviewFailure> | undefined;
};

const selectionOf = ({ connection, scope }: WorktreeSelection) =>
  commentSelection(connection, scope);

export const removeComment = Atom.family(
  ({ connection, scope, commentId }: CommentTarget) =>
    clientRuntime(connection).fn(
      Effect.fn('Comments.remove')(function* (_: void) {
        const view = yield* requestApi(connection, (api) =>
          api.comments.deleteComment({
            params: { worktreeId: scope.worktreeId, commentId },
          }),
        );
        yield* Reactivity.invalidate([
          queryKeys.reviewSurface(connection.environmentId, scope, [
            'comments',
          ]),
        ]);
        return view;
      }),
    ),
);

export const commentRemoval = Atom.family((target: CommentTarget) =>
  commandView(
    removeComment({ ...selectionOf(target), commentId: target.commentId }),
    (result): CommentRemoval => ({
      pending: result.waiting,
      failure: settledFailure(result, (error) =>
        commentFailureText(error, 'The comment was not deleted.'),
      ),
    }),
  ),
);

export const commentReviewPreview = Atom.family(
  (selection: WorktreeSelection) =>
    commandView(
      commentCommands(selectionOf(selection)).preview,
      (result): CommentReviewPreview => {
        const answer = AsyncResult.isSuccess(result) ? result.value : undefined;
        return {
          pending: result.waiting,
          unavailable:
            answer?.kind === 'unavailable'
              ? reviewUnavailableText(answer.reason)
              : settledFailure(result, (error) =>
                  commentFailureText(error, 'GitHub could not be read.'),
                ),
        };
      },
    ),
);

export const commentReviewPost = Atom.family((selection: WorktreeSelection) =>
  commandView(
    commentCommands(selectionOf(selection)).publish,
    (result): CommentReviewPost => ({
      pending: result.waiting,
      failure: settledFailure(result, postReviewFailure),
    }),
  ),
);

export const previewCommentReview = Atom.family(
  (selection: WorktreeSelection) =>
    Atom.fn(
      Effect.fnUntraced(function* (_: void, get: Atom.FnContext) {
        const answer = yield* get.setResult(
          commentCommands(selectionOf(selection)).preview,
          undefined,
        );
        return answer.kind === 'available' ? answer : undefined;
      }),
    ),
);
