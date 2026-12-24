import { useState } from 'react';
import { useAtom, useAtomSet, useAtomValue } from '@effect/atom-react';
import { Exit } from 'effect';
import {
  commentCommands,
  commentedText,
  commentRemoval,
  commentReviewPost,
  commentReviewPreview,
  commentSaving,
  keptReview,
  keptReviewForm,
  previewCommentReview,
  removeComment,
  reviewFormBinding,
  saveComment,
  unfinishedBinding,
  unfinishedComment,
  type CommentDraft,
} from '@porcelain/client/comments';
import {
  commentEditId,
  newCommentId,
  type CommentAnchor,
  type DraftComment,
} from '@porcelain/client/comments/rules';
import type {
  PublishReviewRequest,
  ReviewPreviewResponse,
  ReviewVerdict,
} from '@porcelain/contracts/comments';
import { useCopyText } from '../../../shared/application/copy';
import { useShareText } from '../../../shared/application/share';
import { useWriteAllowed } from '../../access';
import {
  ownerSelection,
  unfinishedKey,
  type CommentOwner,
} from '../queries/comments';

export type ReviewPreview = Extract<
  ReviewPreviewResponse,
  { kind: 'available' }
>;

export function useUnfinishedComment(
  owner: CommentOwner,
  { id, anchor }: { id?: string | undefined; anchor: CommentAnchor },
  comment: DraftComment | undefined,
) {
  const own = comment ? commentEditId(comment.id) : newCommentId(anchor);
  const writing = useAtom(
    unfinishedComment({ ...unfinishedKey(owner), id: id ?? own }),
  );
  const fileText = useAtomValue(
    commentedText(ownerSelection(owner), writing[0]?.anchor ?? anchor),
  );
  return unfinishedBinding(
    writing,
    { anchor, commentId: comment?.id },
    comment?.text,
    fileText,
  );
}

export function useReviewForm(owner: CommentOwner, preview: ReviewPreview) {
  const kept = useAtom(
    keptReview({ ...unfinishedKey(owner), pullRequest: preview.pullRequest }),
  );
  const [verdict, setVerdict] = useState<ReviewVerdict>('comment');
  return {
    verdict,
    setVerdict,
    discard: () => kept[1](undefined),
    ...reviewFormBinding(keptReviewForm(kept, preview), preview, verdict),
  };
}

export function useSaveComment(owner: CommentOwner, draft: CommentDraft) {
  const target = { ...ownerSelection(owner), ...draft };
  const save = useAtomSet(saveComment(target), { mode: 'promiseExit' });
  const allowed = useWriteAllowed(owner.connection.environmentId);
  return {
    ...useAtomValue(commentSaving(target)),
    save: async (text: string) => {
      if (!allowed()) return false;
      return Exit.isSuccess(await save(text));
    },
  };
}

export function useRemoveComment(owner: CommentOwner, commentId: string) {
  const target = { ...ownerSelection(owner), commentId };
  const remove = useAtomSet(removeComment(target), { mode: 'promiseExit' });
  const allowed = useWriteAllowed(owner.connection.environmentId);
  return {
    ...useAtomValue(commentRemoval(target)),
    remove: async () => {
      if (!allowed()) return false;
      return Exit.isSuccess(await remove(undefined));
    },
  };
}

export function useReviewPreview(owner: CommentOwner) {
  const selection = ownerSelection(owner);
  const read = useAtomSet(previewCommentReview(selection), {
    mode: 'promiseExit',
  });
  return {
    ...useAtomValue(commentReviewPreview(selection)),
    read: async (): Promise<ReviewPreview | undefined> => {
      const exit = await read(undefined);
      return Exit.isSuccess(exit) ? exit.value : undefined;
    },
  };
}

export function usePostReview(owner: CommentOwner) {
  const selection = ownerSelection(owner);
  const post = useAtomSet(commentCommands(selection).publish, {
    mode: 'promiseExit',
  });
  const allowed = useWriteAllowed(owner.connection.environmentId);
  return {
    ...useAtomValue(commentReviewPost(selection)),
    run: async (input: PublishReviewRequest) => {
      if (!allowed()) return undefined;
      const exit = await post(input);
      return Exit.isSuccess(exit) ? exit.value : undefined;
    },
  };
}

export function useCopyComments() {
  return useCopyText('comments', 'The comments could not be copied.');
}

export function useShareComments() {
  return useShareText('The comments could not be shared.');
}
