import { Atom } from 'effect/reactivity';
import { useAtom, useAtomMount, useAtomSet } from '@effect/atom-react';

const commentList = Atom.family((_worktree: string) => Atom.make(false));

export function useCommentList(worktree: string) {
  return useAtom(commentList(worktree));
}

export type CommentWriting = { text: string; focus: boolean };

const opened = (text: string): CommentWriting => ({ text, focus: true });

const newComments = Atom.family((_writing: string) => Atom.make(opened('')));

const commentEdits = Atom.family((_writing: string) =>
  Atom.make<Readonly<Record<string, CommentWriting>>>({}),
);

export function useNewComment(writing: string) {
  const [state, set] = useAtom(newComments(writing));
  return {
    ...state,
    write: (text: string) => set({ text, focus: false }),
    focused: () => set((current) => ({ ...current, focus: false })),
    clear: () => set(opened('')),
  };
}

export function useCommentEdit(writing: string, commentId: string) {
  const [edits, set] = useAtom(commentEdits(writing));
  const put = (next: CommentWriting | undefined) =>
    set((current) => {
      const others = Object.fromEntries(
        Object.entries(current).filter(([id]) => id !== commentId),
      );
      return next === undefined ? others : { ...others, [commentId]: next };
    });
  const edit = edits[commentId];
  return {
    edit,
    start: (text: string) => put(opened(text)),
    write: (text: string) => put({ text, focus: false }),
    focused: () => {
      if (edit) put({ ...edit, focus: false });
    },
    stop: () => put(undefined),
  };
}

export function useKeepCommentText(writing: string) {
  useAtomMount(newComments(writing));
  useAtomMount(commentEdits(writing));
  const set = useAtomSet(newComments(writing));
  return { clearNewComment: () => set(opened('')) };
}
