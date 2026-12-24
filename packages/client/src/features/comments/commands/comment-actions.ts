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
  type CommentAnchor,
} from '../rules/comments.ts';
import { commentSelection, readComments } from '../queries/comments.ts';
import { COMMENT_SHOWN_WAIT_MS } from '../../../config/limits.ts';
import { unconfirmedReview } from '../store/review-writing.ts';
import {
  commentCommands,
  postReviewFailure,
  REVIEW_MAY_HAVE_POSTED,
  reviewKey,
} from './comments.ts';

type CommentTarget = WorktreeSelection & { readonly commentId: string };

export type CommentDraft =
  | { readonly anchor: CommentAnchor; readonly from?: string | undefined }
  | { readonly commentId: string };

type CommentDraftTarget = WorktreeSelection & CommentDraft;

export type CommentSaving = {
  readonly pending: boolean;
  readonly saved: boolean;
  readonly failure: string | undefined;
};

export type CommentRemoval = {
  readonly pending: boolean;
  readonly gone: boolean;
  readonly failure: string | undefined;
};

export type CommentReviewPreview = {
  readonly pending: boolean;
  readonly ready: boolean;
  readonly unavailable: string | undefined;
};

export type CommentReviewPost = {
  readonly pending: boolean;
  readonly failure: ReturnType<typeof postReviewFailure> | undefined;
};

const selectionOf = ({ connection, scope }: WorktreeSelection) =>
  commentSelection(connection, scope);

const draftKey = (target: CommentDraftTarget): CommentDraftTarget => {
  const selection = selectionOf(target);
  if ('commentId' in target)
    return { ...selection, commentId: target.commentId };
  return target.from === undefined
    ? { ...selection, anchor: target.anchor }
    : { ...selection, anchor: target.anchor, from: target.from };
};

const saveDraft = Atom.family((target: CommentDraftTarget) =>
  clientRuntime(target.connection).fn(
    Effect.fn('Comments.save')(function* (text: string, get: Atom.FnContext) {
      const worktreeId = target.scope.worktreeId;
      const view = yield* requestApi(target.connection, (api) =>
        'commentId' in target
          ? api.comments.editComment({
              params: { worktreeId, commentId: target.commentId },
              payload: { text },
            })
          : api.comments.addComment({
              params: { worktreeId },
              payload: { anchor: target.anchor, text },
            }),
      );
      yield* Reactivity.invalidate([
        queryKeys.reviewSurface(target.connection.environmentId, target.scope, [
          'comments',
        ]),
      ]);
      yield* get
        .result(readComments(selectionOf(target)), { suspendOnWaiting: true })
        .pipe(Effect.timeout(COMMENT_SHOWN_WAIT_MS), Effect.ignore);
      return view;
    }),
  ),
);

export const saveComment = (target: CommentDraftTarget) =>
  saveDraft(draftKey(target));

export const commentSaving = Atom.family((target: CommentDraftTarget) =>
  commandView(saveComment(target), (result): CommentSaving => ({
    pending: result.waiting,
    saved: AsyncResult.isSuccess(result),
    failure: settledFailure(result, (error) =>
      commentFailureText(error, 'The comment was not saved. Try again.'),
    ),
  })),
);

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
      gone: result.waiting || AsyncResult.isSuccess(result),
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
          ready: !result.waiting && answer?.kind === 'available',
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
    (result, get): CommentReviewPost => ({
      pending: result.waiting,
      failure:
        settledFailure(result, postReviewFailure) ??
        (!result.waiting && get(unconfirmedReview(reviewKey(selection))).length
          ? { message: REVIEW_MAY_HAVE_POSTED, showPullRequest: true }
          : undefined),
    }),
  ),
);

export const readReviewAhead = Atom.family((selection: WorktreeSelection) =>
  Atom.make((get) => {
    get.set(commentCommands(selectionOf(selection)).preview, undefined);
  }).pipe(Atom.setIdleTTL(0)),
);

export const continueToReview = Atom.family((selection: WorktreeSelection) =>
  Atom.fn(
    Effect.fnUntraced(function* (_: void, get: Atom.FnContext) {
      const preview = commentCommands(selectionOf(selection)).preview;
      const ahead = get(commentReviewPreview(selection));
      const answer = yield* ahead.pending || ahead.ready
        ? get.result(preview, { suspendOnWaiting: true })
        : get.setResult(preview, undefined);
      return answer.kind === 'available' ? answer : undefined;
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
