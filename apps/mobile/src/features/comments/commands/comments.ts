import { useState } from 'react';
import { useAtom, useAtomSet, useAtomValue } from '@effect/atom-react';
import { Exit } from 'effect';
import type { Atom } from 'effect/reactivity';
import {
  commandBinding,
  commentCommands,
  commentRemoval,
  commentReviewPost,
  commentReviewPreview,
  previewCommentReview,
  removeComment,
} from '@porcelain/client/comments';
import {
  commentFailureText,
  type CommentAnchor,
} from '@porcelain/client/comments/rules';
import type {
  PublishReviewRequest,
  ReviewPreviewResponse,
} from '@porcelain/contracts/comments';
import { useCopyText } from '../../../shared/application/copy';
import { useWriteAllowed } from '../../access';
import { ownerSelection, type CommentOwner } from '../queries/comments';

export type ReviewPreview = Extract<
  ReviewPreviewResponse,
  { kind: 'available' }
>;

function useBound<I, A, E>(command: Atom.AtomResultFn<I, A, E>) {
  return commandBinding(useAtom(command, { mode: 'promiseExit' }));
}

function useCommand<I, A, E>(
  owner: CommentOwner,
  command: Atom.AtomResultFn<I, A, E>,
  describeFailure: (error: unknown) => string,
) {
  const bound = useBound(command);
  const allowed = useWriteAllowed(owner.connection.environmentId);
  const [failure, setFailure] = useState<string>();
  return {
    failure,
    waiting: bound.waiting,
    run: async (input: I): Promise<A | undefined> => {
      if (!allowed()) return undefined;
      setFailure(undefined);
      try {
        return await bound.run(input);
      } catch (error) {
        setFailure(describeFailure(error));
        return undefined;
      }
    },
  };
}

export function useSaveComment(owner: CommentOwner) {
  const commands = commentCommands(ownerSelection(owner));
  const add = useCommand(owner, commands.add, (error) =>
    commentFailureText(error, 'The comment was not saved. Try again.'),
  );
  const edit = useCommand(owner, commands.edit, (error) =>
    commentFailureText(error, 'The comment was not saved. Try again.'),
  );
  return {
    failure: add.failure ?? edit.failure,
    waiting: add.waiting || edit.waiting,
    add: (anchor: CommentAnchor, text: string) => add.run({ anchor, text }),
    edit: (commentId: string, text: string) => edit.run({ commentId, text }),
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
