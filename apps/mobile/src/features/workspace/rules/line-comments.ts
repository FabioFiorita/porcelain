import {
  shownLines,
  type CommentAnchor,
  type UnfinishedComment,
} from '@porcelain/client/comments/rules';
import type { RenderLine } from '../../../shared/rules/render-model';

const SNAPSHOT_CHARACTERS = 64_000;
const NOTE_CHARACTERS = 100;
const NOTE = 'comment:';

export type LineAnchor = Extract<CommentAnchor, { kind: 'lines' }>;
export type NotedComment = {
  readonly id: string;
  readonly anchor: CommentAnchor;
  readonly text: string;
  readonly outdated?: boolean;
  readonly movedFrom?: UnfinishedComment['movedFrom'];
  readonly unfinished?: boolean;
};
type Side = LineAnchor['side'];
type ReviewRange = {
  readonly startLine: number;
  readonly endLine: number;
  readonly side?: Side | undefined;
};

export function codeLines(source: string): RenderLine[] {
  return source
    .replaceAll('\r\n', '\n')
    .split('\n')
    .map((text, index) => ({
      id: String(index + 1),
      text,
      newLine: index + 1,
    }));
}

function lineOn(line: RenderLine, side: Side) {
  if (line.kind === 'gap') return undefined;
  if (side === 'deletions')
    return line.kind === 'added' ? undefined : line.oldLine;
  return line.kind === 'removed' ? undefined : line.newLine;
}

function linesInRange(
  lines: readonly RenderLine[],
  { side, start, end }: Pick<LineAnchor, 'side' | 'start' | 'end'>,
) {
  return lines.filter((line) => {
    const number = lineOn(line, side);
    return number !== undefined && number >= start && number <= end;
  });
}

function snapshot(lines: readonly RenderLine[]) {
  return lines.map((line) => line.text).join('\n');
}

export function lineCommentAnchor(
  path: string,
  lines: readonly RenderLine[],
  range: ReviewRange,
): { anchor: LineAnchor } | { refused: string } {
  const side = range.side ?? 'additions';
  const start = Math.min(range.startLine, range.endLine);
  const end = Math.max(range.startLine, range.endLine);
  const text = snapshot(linesInRange(lines, { side, start, end }));
  if (text.length > SNAPSHOT_CHARACTERS)
    return { refused: 'Select fewer lines to comment on them.' };
  return { anchor: { kind: 'lines', path, side, start, end, text } };
}

export function selectionLabel(range: ReviewRange) {
  const start = Math.min(range.startLine, range.endLine);
  const end = Math.max(range.startLine, range.endLine);
  const lines = start === end ? `line ${start}` : `lines ${start}–${end}`;
  return range.side === 'deletions'
    ? `Removed ${lines}`
    : `${lines.charAt(0).toUpperCase()}${lines.slice(1)}`;
}

function attachedLine(lines: readonly RenderLine[], comment: NotedComment) {
  const { anchor } = comment;
  if (anchor.kind !== 'lines' || comment.outdated) return undefined;
  const place = shownLines(
    { anchor, movedFrom: comment.movedFrom },
    (wanted) => {
      const range = linesInRange(lines, wanted);
      return range.length === wanted.end - wanted.start + 1 &&
        range.every(
          (line, index) => lineOn(line, wanted.side) === wanted.start + index,
        )
        ? snapshot(range)
        : undefined;
    },
  );
  return place && linesInRange(lines, place).at(-1)?.id;
}

function noteState({ outdated, unfinished }: NotedComment) {
  if (unfinished) return 'Unfinished';
  return outdated ? 'Outdated draft' : 'Draft';
}

export function withUnfinished(
  drafts: readonly NotedComment[],
  unfinished: readonly UnfinishedComment[],
): readonly NotedComment[] {
  const written = unfinished.filter(({ text }) => text.trim() !== '');
  return [
    ...drafts.map((draft) => {
      const edit = written.find(({ commentId }) => commentId === draft.id);
      return edit ? { ...draft, text: edit.text, unfinished: true } : draft;
    }),
    ...written
      .filter(({ commentId }) => commentId === undefined)
      .map(({ id, anchor, text, movedFrom }) => ({
        id,
        anchor,
        text,
        movedFrom,
        unfinished: true,
      })),
  ];
}

function noteText(comment: NotedComment, attached: boolean) {
  const { anchor } = comment;
  let where = 'File';
  if (anchor.kind === 'lines') {
    const label = selectionLabel({
      startLine: anchor.start,
      endLine: anchor.end,
      side: anchor.side,
    });
    where = attached ? label : `Original ${label.toLowerCase()}`;
  }
  const body = comment.text.replace(/\s+/g, ' ').trim();
  const shown =
    body.length > NOTE_CHARACTERS
      ? `${body.slice(0, NOTE_CHARACTERS - 1)}…`
      : body;
  return `${where} · ${noteState(comment)}: ${shown}`;
}

export function withDraftNotes(
  lines: readonly RenderLine[],
  drafts: readonly NotedComment[],
): readonly RenderLine[] {
  if (drafts.length === 0) return lines;
  const top: RenderLine[] = [];
  const after = new Map<string, RenderLine[]>();
  for (const draft of drafts) {
    const id = attachedLine(lines, draft);
    const note: RenderLine = {
      id: `${NOTE}${draft.id}`,
      kind: 'gap',
      text: noteText(draft, id !== undefined),
    };
    if (id === undefined) top.push(note);
    else after.set(id, [...(after.get(id) ?? []), note]);
  }
  return [
    ...top,
    ...lines.flatMap((line) => [line, ...(after.get(line.id) ?? [])]),
  ];
}

export function attachedDrafts(
  lines: readonly RenderLine[],
  drafts: readonly NotedComment[],
) {
  return drafts.filter((draft) => attachedLine(lines, draft) !== undefined);
}

export function noteComment(id: string) {
  return id.startsWith(NOTE) ? id.slice(NOTE.length) : undefined;
}
