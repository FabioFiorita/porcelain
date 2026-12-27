import type { DiffLine } from '@porcelain/client/changes/rules';
import type {
  LineTurn,
  WalkthroughExcerpt,
} from '@porcelain/client/walkthroughs/rules';

type Side = WalkthroughExcerpt['side'];

export type ExcerptSegment = {
  readonly lines: readonly DiffLine[];
  readonly notes: WalkthroughExcerpt['notes'];
  readonly turns: readonly LineTurn[];
};

function numberOn(line: DiffLine, side: Side) {
  if (side === 'old') return line.kind === 'added' ? undefined : line.oldLine;
  return line.kind === 'removed' ? undefined : line.newLine;
}

export function excerptSegments(
  lines: readonly DiffLine[],
  { side, notes }: Pick<WalkthroughExcerpt, 'side' | 'notes'>,
  turns: readonly LineTurn[],
): ExcerptSegment[] {
  const segments: ExcerptSegment[] = [];
  let open: DiffLine[] = [];
  for (const line of lines) {
    open.push(line);
    const noted = notes.filter((note) => note.line === numberOn(line, side));
    const asked = turns.filter(
      (turn) => turn.asked.end === numberOn(line, turn.asked.side),
    );
    if (noted.length === 0 && asked.length === 0) continue;
    segments.push({ lines: open, notes: noted, turns: asked });
    open = [];
  }
  if (open.length > 0) segments.push({ lines: open, notes: [], turns: [] });
  return segments;
}
