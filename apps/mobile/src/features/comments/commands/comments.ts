import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { Exit } from 'effect';
import {
  commentCommands,
  commentRemoval,
  commentReviewPost,
  commentReviewPreview,
  commentSaving,
  previewCommentReview,
  removeComment,
  saveComment,
  type CommentDraft,
} from '@porcelain/client/comments';
import type {
  PublishReviewRequest,
  ReviewPreviewResponse,
} from '@porcelain/contracts/comments';
import { useCopyText } from '../../../shared/application/copy';
import { useShareText } from '../../../shared/application/share';
import { useWriteAllowed } from '../../access';
import { ownerSelection, type CommentOwner } from '../queries/comments';

export type ReviewPreview = Extract<
  ReviewPreviewResponse,
  { kind: 'available' }
>;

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
