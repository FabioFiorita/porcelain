import * as Schema from 'effect/Schema';
import {
  addCommentRequestSchema,
  areUniqueLines,
  followedLines,
  type CommentsResponse,
  type LineSpan,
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
  readonly movedFrom?: LineSpan | undefined;
};
type LinesAnchor = Extract<CommentAnchor, { kind: 'lines' }>;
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

export function commentIdAt(
  anchor: LinesAnchor,
  unfinished: readonly UnfinishedPlace[],
): string {
  const own = newCommentId(anchor);
  const there = unfinished.find(
    ({ anchor: kept, commentId }) =>
      commentId === undefined && newCommentId(kept) === own,
  );
  if (there) return there.id;
  return unfinished.some(({ id }) => id === own)
    ? JSON.stringify([own, anchor.text])
    : own;
}

export function followedPath(anchor: CommentAnchor): string | undefined {
  return anchor.kind === 'lines' && anchor.side === 'additions'
    ? anchor.path
    : undefined;
}

export function followedPlace(
  anchor: CommentAnchor,
  fileText: string | undefined,
): Pick<UnfinishedPlace, 'anchor' | 'movedFrom'> {
  if (
    anchor.kind !== 'lines' ||
    anchor.side === 'deletions' ||
    fileText === undefined
  )
    return { anchor };
  const found = followedLines(fileText, anchor);
  if (!found || found.start === anchor.start) return { anchor };
  return {
    anchor: { ...anchor, ...found },
    movedFrom: { start: anchor.start, end: anchor.end },
  };
}

export function anchorInFile(
  anchor: CommentAnchor,
  fileText: string | undefined,
): CommentAnchor {
  return anchor.kind === 'lines' &&
    anchor.side === 'additions' &&
    fileText !== undefined &&
    areUniqueLines(fileText, anchor)
    ? { ...anchor, unique: true }
    : anchor;
}

export function shownLines(
  {
    anchor,
    movedFrom,
  }: {
    readonly anchor: LinesAnchor;
    readonly movedFrom?: LineSpan | undefined;
  },
  textAt: (
    lines: Omit<LinesAnchor, 'kind' | 'path' | 'text'>,
  ) => string | undefined,
): LinesAnchor | undefined {
  return [anchor, ...(movedFrom ? [{ ...anchor, ...movedFrom }] : [])].find(
    (place) => textAt(place) === anchor.text,
  );
}

export function commentEditId(commentId: string): string {
  return JSON.stringify(['edit', commentId]);
}

export function readUnfinished(
  id: string,
  entry: { readonly text: string; readonly about?: unknown } | undefined,
): UnfinishedComment | undefined {
  const about = decodeAbout(entry?.about);
  return about._tag === 'Some'
    ? { ...about.value, id, text: entry?.text ?? '' }
    : undefined;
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
