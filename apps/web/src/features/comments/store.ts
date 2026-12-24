import { Atom } from 'effect/reactivity';
import { useAtom, useAtomMount, useAtomValue } from '@effect/atom-react';
import {
  commentedText,
  followedComments,
  followedPlaces,
  unfinishedBinding,
  unfinishedComment,
} from '@porcelain/client/comments';
import {
  commentEditId,
  type DraftComment,
  type UnfinishedPlace,
} from '@porcelain/client/comments/rules';
import { ownerSelection, type CommentOwner } from './queries/comments';

const commentList = Atom.family((_worktree: string) => Atom.make(false));

export function useCommentList(worktree: string) {
  return useAtom(commentList(worktree));
}

const openEdits = Atom.family((_place: string) =>
  Atom.make<Readonly<Record<string, 'arriving' | 'open' | undefined>>>({}),
);

function worktreeOf(owner: CommentOwner) {
  const { connection, scope } = ownerSelection(owner);
  return {
    environmentId: connection.environmentId,
    worktreeId: scope.worktreeId,
  };
}

export function useUnfinishedComments(owner: CommentOwner) {
  return useAtomValue(followedComments(ownerSelection(owner)));
}

export function useUnfinishedPlaces(owner: CommentOwner) {
  return useAtomValue(followedPlaces(ownerSelection(owner)));
}

export function useUnfinishedComment(
  owner: CommentOwner,
  place: UnfinishedPlace,
  original?: string,
) {
  const writing = useAtom(
    unfinishedComment({ ...worktreeOf(owner), id: place.id }),
  );
  const anchor = writing[0]?.anchor ?? place.anchor;
  const fileText = useAtomValue(commentedText(ownerSelection(owner), anchor));
  return unfinishedBinding(writing, place, original, fileText);
}

export function useCommentEdit(
  owner: CommentOwner,
  comment: DraftComment,
  place: string,
) {
  const [edits, setEdits] = useAtom(openEdits(place));
  const { kept, text, write, drop, dropSent } = useUnfinishedComment(
    owner,
    {
      id: commentEditId(comment.id),
      anchor: comment.anchor,
      commentId: comment.id,
    },
    comment.text,
  );
  const opened = edits[comment.id];
  const put = (state: 'arriving' | 'open' | undefined) =>
    setEdits((current) => ({ ...current, [comment.id]: state }));
  return {
    editing:
      comment.publication.status === 'draft' && (opened !== undefined || kept),
    arriving: opened === 'arriving',
    text,
    start: () => put('arriving'),
    arrived: () => put('open'),
    write: (text: string) => {
      if (opened === undefined) put('open');
      write(text);
    },
    discard: () => {
      drop();
      put(undefined);
    },
    saved: (sent: string) => {
      dropSent(sent);
      put(undefined);
    },
  };
}

export function useKeepOpenEdits(place: string) {
  useAtomMount(openEdits(place));
}
