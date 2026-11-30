import { Atom } from 'effect/reactivity';
import { useAtom } from '@effect/atom-react';

const commentList = Atom.family((_worktree: string) => Atom.make(false));

export function useCommentList(worktree: string) {
  return useAtom(commentList(worktree));
}
