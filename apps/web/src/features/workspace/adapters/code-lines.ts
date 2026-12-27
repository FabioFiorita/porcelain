import type { FileDiffMetadata, SelectedLineRange } from '@pierre/diffs';

type CodeLine = {
  side: 'additions' | 'deletions';
  line: number;
  text: string;
  kind: 'Added' | 'Removed' | 'Unchanged';
};

const clean = (line: string | undefined) => (line ?? '').replace(/\r?\n$/, '');

function diffLines(diff: FileDiffMetadata): CodeLine[] {
  return diff.hunks.flatMap((hunk) => {
    const added = (index: number, kind: CodeLine['kind']): CodeLine => ({
      side: 'additions',
      line: hunk.additionStart + index - hunk.additionLineIndex,
      text: clean(diff.additionLines[index]),
      kind,
    });
    return hunk.hunkContent.flatMap((block) =>
      block.type === 'context'
        ? Array.from({ length: block.lines }, (_, offset) =>
            added(block.additionLineIndex + offset, 'Unchanged'),
          )
        : [
            ...Array.from({ length: block.deletions }, (_, offset) => {
              const index = block.deletionLineIndex + offset;
              return {
                side: 'deletions' as const,
                line: hunk.deletionStart + index - hunk.deletionLineIndex,
                text: clean(diff.deletionLines[index]),
                kind: 'Removed' as const,
              };
            }),
            ...Array.from({ length: block.additions }, (_, offset) =>
              added(block.additionLineIndex + offset, 'Added'),
            ),
          ],
    );
  });
}

function fileLines(contents: string): CodeLine[] {
  const lines = contents.split(/\r?\n/);
  if (lines.length > 1 && lines.at(-1) === '') lines.pop();
  return lines.map((text, index) => ({
    side: 'additions',
    line: index + 1,
    text,
    kind: 'Unchanged',
  }));
}

export function stepLine(
  source:
    | { kind: 'diff'; fileDiff: FileDiffMetadata }
    | { kind: 'file'; contents: string },
  current: SelectedLineRange | undefined,
  move: { by: 1 | -1; extend: boolean },
):
  | {
      range: SelectedLineRange & { side: CodeLine['side'] };
      label: string;
    }
  | undefined {
  const lines =
    source.kind === 'diff'
      ? diffLines(source.fileDiff)
      : fileLines(source.contents);
  const side = current?.side ?? 'additions';
  const endSide = current?.endSide ?? side;
  const at = current
    ? lines.findIndex(
        (item) => item.side === endSide && item.line === current.end,
      )
    : -1;
  const extending = move.extend && at !== -1;
  let index = at + move.by;
  if (at === -1)
    index = Math.max(
      lines.findIndex((item) => item.kind !== 'Unchanged'),
      0,
    );
  while (extending && lines[index] && lines[index]?.side !== side)
    index += move.by;
  const next = lines[index] ?? lines[at];
  if (!next) return undefined;
  if (!extending || !current)
    return {
      range: { start: next.line, end: next.line, side: next.side },
      label: `${source.kind === 'file' ? 'Line' : `${next.kind} line`} ${next.line}: ${next.text.trim() || 'empty'}`,
    };
  const first = Math.min(current.start, next.line);
  const last = Math.max(current.start, next.line);
  return {
    range: { start: current.start, end: next.line, side },
    label:
      first === last
        ? `Line ${first} selected`
        : `Lines ${first} to ${last} selected`,
  };
}
