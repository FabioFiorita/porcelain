import { AsyncResult, Atom } from 'effect/reactivity';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { readTextFile } from '../../files/queries/text.ts';
import type { CommentAnchor } from '../rules/comments.ts';
import {
  followedPath,
  followedPlace,
  type UnfinishedComment,
  type UnfinishedPlace,
} from '../rules/unfinished.ts';
import { unfinishedComments } from '../store/unfinished.ts';
import { commentSelection } from './comments.ts';

const fileText = Atom.family((file: WorktreeSelection & { path: string }) =>
  Atom.make((get): string | undefined => {
    const read = get(readTextFile(file));
    return AsyncResult.isSuccess(read) && 'text' in read.value
      ? read.value.text
      : undefined;
  }),
);
const noText = Atom.make((): string | undefined => undefined);

export function commentedText(
  { connection, scope }: WorktreeSelection,
  anchor: CommentAnchor,
) {
  const path = followedPath(anchor);
  return path === undefined
    ? noText
    : fileText({ ...commentSelection(connection, scope), path });
}

export const followedComments = Atom.family((selection: WorktreeSelection) =>
  Atom.make((get): readonly UnfinishedComment[] =>
    get(
      unfinishedComments({
        environmentId: selection.connection.environmentId,
        worktreeId: selection.scope.worktreeId,
      }),
    ).map((comment) => ({
      ...comment,
      ...followedPlace(
        comment.anchor,
        get(commentedText(selection, comment.anchor)),
      ),
    })),
  ),
);

export const followedPlaces = Atom.family((selection: WorktreeSelection) =>
  Atom.make((get): readonly UnfinishedPlace[] =>
    get(followedComments(selection)).map(
      ({ id, anchor, commentId, movedFrom }) => ({
        id,
        anchor,
        commentId,
        movedFrom,
      }),
    ),
  ),
);
