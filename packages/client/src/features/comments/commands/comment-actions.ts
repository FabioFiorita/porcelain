import { Cause, Effect } from 'effect';
import { AsyncResult, Atom, Reactivity } from 'effect/reactivity';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { requestApi } from '../../../shared/api/client.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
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

export type CommentReview = {
  readonly preview: {
    readonly pending: boolean;
    readonly unavailable: string | undefined;
  };
  readonly post: {
    readonly pending: boolean;
    readonly failure: ReturnType<typeof postReviewFailure> | undefined;
  };
};

const selectionOf = ({ connection, scope }: WorktreeSelection) =>
  commentSelection(connection, scope);

const failureOf = <A>(
  result: AsyncResult.AsyncResult<unknown, unknown>,
  describe: (error: unknown) => A,
) =>
  AsyncResult.isFailure(result)
    ? describe(Cause.squash(result.cause))
    : undefined;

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
  Atom.readable((get): CommentRemoval => {
    const result = get(
      removeComment({ ...selectionOf(target), commentId: target.commentId }),
    );
    return {
      pending: result.waiting,
      failure: failureOf(result, (error) =>
        commentFailureText(error, 'The comment was not deleted.'),
      ),
    };
  }),
);

export const commentReview = Atom.family((selection: WorktreeSelection) =>
  Atom.readable((get): CommentReview => {
    const commands = commentCommands(selectionOf(selection));
    const preview = get(commands.preview);
    const answer = AsyncResult.isSuccess(preview) ? preview.value : undefined;
    const post = get(commands.publish);
    return {
      preview: {
        pending: preview.waiting,
        unavailable:
          answer?.kind === 'unavailable'
            ? reviewUnavailableText(answer.reason)
            : failureOf(preview, (error) =>
                commentFailureText(error, 'GitHub could not be read.'),
              ),
      },
      post: {
        pending: post.waiting,
        failure: failureOf(post, postReviewFailure),
      },
    };
  }),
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
