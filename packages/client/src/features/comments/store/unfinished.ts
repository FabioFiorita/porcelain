import { Atom } from 'effect/reactivity';
import { unsentTexts } from '../../unsent/store/unsent.ts';
import {
  readUnfinished,
  type UnfinishedComment,
  type UnfinishedPlace,
} from '../rules/unfinished.ts';

type Worktree = {
  readonly environmentId: string;
  readonly worktreeId: string;
};

const prefix = (worktreeId: string) => `comment:${worktreeId}:`;

export const unfinishedComment = Atom.family(
  ({ environmentId, worktreeId, id }: Worktree & { readonly id: string }) => {
    const key = `${prefix(worktreeId)}${id}`;
    return Atom.writable<
      UnfinishedComment | undefined,
      Omit<UnfinishedComment, 'id'> | undefined
    >(
      (get) => readUnfinished(id, get(unsentTexts(environmentId))[key]),
      (ctx, comment) => {
        ctx.set(unsentTexts(environmentId), {
          [key]: comment && {
            text: comment.text,
            about: {
              anchor: comment.anchor,
              ...(comment.commentId && { commentId: comment.commentId }),
            },
          },
        });
      },
    );
  },
);

export const unfinishedComments = Atom.family(
  ({ environmentId, worktreeId }: Worktree) =>
    Atom.make((get): readonly UnfinishedComment[] => {
      const start = prefix(worktreeId);
      return Object.entries(get(unsentTexts(environmentId))).flatMap(
        ([key, entry]) => {
          const comment = key.startsWith(start)
            ? readUnfinished(key.slice(start.length), entry)
            : undefined;
          return comment ? [comment] : [];
        },
      );
    }),
);

export const unfinishedPlaces = Atom.family((worktree: Worktree) =>
  Atom.make((get): readonly UnfinishedPlace[] =>
    get(unfinishedComments(worktree)).map(({ id, anchor, commentId }) => ({
      id,
      anchor,
      commentId,
    })),
  ),
);
