import type { CommentAnchor } from '@porcelain/client/comments/rules';
import { useAtomRefresh, useAtomValue } from '@effect/atom-react';
import {
  commentSelection,
  commentsRead,
  readComments,
} from '@porcelain/client/comments';
import type { ReviewScope } from '@porcelain/client/changes/rules';
import type { ConnectionContext } from '@/shared/workspace/connection';

export type LineAnchor = Extract<CommentAnchor, { kind: 'lines' }>;

export type CommentOwner = {
  base?: string | undefined;
  jump?:
    | ((
        anchor: LineAnchor,
        surface: NonNullable<LineAnchor['surface']>,
      ) => void)
    | undefined;
  scope: ReviewScope;
  context: ConnectionContext;
};

export function ownerSelection({ scope, context }: CommentOwner) {
  return commentSelection(context.connection, scope);
}

export function useComments(owner: CommentOwner) {
  const atom = readComments(ownerSelection(owner));
  return {
    ...commentsRead(useAtomValue(atom)),
    refresh: useAtomRefresh(atom),
  };
}
