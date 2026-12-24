import { Option, Schema } from 'effect';
import {
  addCommentRequestSchema,
  type CommentsResponse,
} from '@porcelain/contracts/comments';
import { openComments, type CommentAnchor } from './comments.ts';

const aboutSchema = Schema.Struct({
  anchor: addCommentRequestSchema.fields.anchor,
  commentId: Schema.optionalKey(Schema.String),
});
const decodeAbout = Schema.decodeUnknownOption(aboutSchema);

export type UnfinishedPlace = {
  readonly id: string;
  readonly anchor: CommentAnchor;
  readonly commentId?: string | undefined;
};
export type UnfinishedComment = UnfinishedPlace & { readonly text: string };

export function newCommentId(anchor: CommentAnchor): string {
  switch (anchor.kind) {
    case 'lines':
      return JSON.stringify([
        'lines',
        anchor.path,
        anchor.side,
        anchor.start,
        anchor.end,
      ]);
    case 'file':
      return JSON.stringify(['file', anchor.path]);
    case 'step':
      return JSON.stringify(['on-step', anchor.title]);
    case 'node':
      return JSON.stringify(['on-step', anchor.title, anchor.node]);
  }
}

export function commentEditId(commentId: string): string {
  return JSON.stringify(['edit', commentId]);
}

export function readUnfinished(
  id: string,
  entry: { readonly text: string; readonly about?: unknown } | undefined,
): UnfinishedComment | undefined {
  return Option.getOrUndefined(
    Option.map(decodeAbout(entry?.about), (about) => ({
      ...about,
      id,
      text: entry?.text ?? '',
    })),
  );
}

export function unfinishedElsewhere(
  comments: readonly UnfinishedComment[],
  view: CommentsResponse | undefined,
): readonly UnfinishedComment[] {
  const open = new Set(openComments(view).map(({ id }) => id));
  return comments.filter(
    ({ commentId }) =>
      commentId === undefined || (view !== undefined && !open.has(commentId)),
  );
}

export function unfinishedCount(
  comments: readonly UnfinishedComment[],
  view: CommentsResponse | undefined,
): number {
  return unfinishedElsewhere(comments, view).filter(
    ({ text }) => text.trim() !== '',
  ).length;
}

export function unfinishedCountLabel(count: number): string {
  return count === 1 ? '1 unfinished comment' : `${count} unfinished comments`;
}
