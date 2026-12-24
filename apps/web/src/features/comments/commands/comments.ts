import { useState } from 'react';
import { useAtom, useAtomSet, useAtomValue } from '@effect/atom-react';
import { Exit } from 'effect';
import type {
  PublishReviewRequest,
  ReviewPreviewResponse,
  ReviewVerdict,
} from '@porcelain/contracts/comments';
import {
  commentCommands,
  commentRemoval,
  commentReviewPost,
  commentReviewPreview,
  commentSaving,
  keptReview,
  previewCommentReview,
  removeComment,
  reviewFormBinding,
  saveComment,
  type CommentDraft,
} from '@porcelain/client/comments';
import {
  reviewFormFrom,
  type ReviewForm,
} from '@porcelain/client/comments/rules';
import { ownerSelection, type CommentOwner } from '../queries/comments';

export type ReviewPreview = Extract<
  ReviewPreviewResponse,
  { kind: 'available' }
>;

export function useSaveComment(
  owner: CommentOwner,
  draft: CommentDraft,
  onSaved: () => void,
) {
  const target = { ...ownerSelection(owner), ...draft };
  const save = useAtomSet(saveComment(target), { mode: 'promiseExit' });
  const { pending, saved, failure } = useAtomValue(commentSaving(target));
  return {
    waiting: pending,
    saved,
    failure,
    submit: async (text: string) => {
      if (pending) return;
      if (Exit.isSuccess(await save(text))) onSaved();
    },
  };
}

export function useReviewPreview(
  owner: CommentOwner,
  onReview: (preview: ReviewPreview) => void,
) {
  const selection = ownerSelection(owner);
  const read = useAtomSet(previewCommentReview(selection), {
    mode: 'promiseExit',
  });
  const { pending, unavailable } = useAtomValue(
    commentReviewPreview(selection),
  );
  return {
    unavailable,
    waiting: pending,
    read: async () => {
      const exit = await read(undefined);
      if (Exit.isSuccess(exit) && exit.value) onReview(exit.value);
    },
  };
}

export function useReviewForm(owner: CommentOwner, preview: ReviewPreview) {
  const { connection, scope } = ownerSelection(owner);
  const [kept, setKept] = useAtom(
    keptReview({
      environmentId: connection.environmentId,
      worktreeId: scope.worktreeId,
    }),
  );
  const [verdict, setVerdict] = useState<ReviewVerdict>('comment');
  return {
    verdict,
    setVerdict,
    ...reviewFormBinding(
      [
        reviewFormFrom(preview, kept),
        (change: (form: ReviewForm) => ReviewForm) =>
          setKept((current) => ({
            preview,
            form: change(reviewFormFrom(preview, current)),
          })),
      ],
      preview,
      verdict,
    ),
  };
}

export function usePostReview(
  owner: CommentOwner,
  onPosted: (url: string) => void,
) {
  const selection = ownerSelection(owner);
  const post = useAtomSet(commentCommands(selection).publish, {
    mode: 'promiseExit',
  });
  const { pending, failure } = useAtomValue(commentReviewPost(selection));
  return {
    failure,
    waiting: pending,
    post: async (input: PublishReviewRequest) => {
      const exit = await post(input);
      if (Exit.isSuccess(exit)) onPosted(exit.value.url);
    },
  };
}

export function useRemoveComment(owner: CommentOwner, commentId: string) {
  const target = { ...ownerSelection(owner), commentId };
  const { pending, failure } = useAtomValue(commentRemoval(target));
  const remove = useAtomSet(removeComment(target));
  return { failure, waiting: pending, remove: () => remove(undefined) };
}
