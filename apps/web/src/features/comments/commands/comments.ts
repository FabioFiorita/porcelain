import { useAtom, useAtomSet, useAtomValue } from '@effect/atom-react';
import { Exit } from 'effect';
import type { Atom } from 'effect/reactivity';
import type {
  PublishReviewRequest,
  ReviewPreviewResponse,
} from '@porcelain/contracts/comments';
import { useState } from 'react';
import {
  commandBinding,
  commentCommands,
  commentRemoval,
  commentReviewPost,
  commentReviewPreview,
  previewCommentReview,
  removeComment,
} from '@porcelain/client/comments';
import { commentFailureText as failureText } from '@porcelain/client/comments/rules';
import { ownerSelection, type CommentOwner } from '../queries/comments';

function useCommand<I, A, E>(atom: Atom.AtomResultFn<I, A, E>) {
  return commandBinding(useAtom(atom, { mode: 'promiseExit' }));
}

export function useCommentCommands(owner: CommentOwner) {
  const commands = commentCommands(ownerSelection(owner));
  return {
    add: useCommand(commands.add),
    edit: useCommand(commands.edit),
  };
}

export type ReviewPreview = Extract<
  ReviewPreviewResponse,
  { kind: 'available' }
>;

export function useCommentSubmission(
  save: ((text: string) => Promise<unknown>) | undefined,
  onSaved: () => void,
) {
  const [waiting, setWaiting] = useState(false);
  const [failure, setFailure] = useState<string>();
  return {
    waiting,
    failure,
    submit: async (text: string) => {
      if (!save || waiting) return;
      setWaiting(true);
      setFailure(undefined);
      try {
        await save(text);
        onSaved();
      } catch (error) {
        setFailure(failureText(error, 'The comment was not saved. Try again.'));
      }
      setWaiting(false);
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
