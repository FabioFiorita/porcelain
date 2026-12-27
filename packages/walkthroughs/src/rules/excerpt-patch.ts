import { processFile } from '@pierre/diffs/utils/parsePatchFiles';
import type { WalkthroughDraft } from '../models/guide.ts';

type Lines = Pick<
  WalkthroughDraft['stops'][number]['excerpts'][number],
  'path' | 'side' | 'start' | 'end'
>;
type HunkLine = { text: string; old: number; new: number };

const LONGEST_EXCERPT = 60;
const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

function hunkLines(hunk: string): HunkLine[] {
  const [header = '', ...body] = hunk.replace(/\n$/, '').split('\n');
  const starts = HUNK_HEADER.exec(header);
  if (!starts) return [];
  const [, oldStart, oldCount, newStart, newCount] = starts;
  let oldLine = Number(oldStart) + (oldCount === '0' ? 1 : 0);
  let newLine = Number(newStart) + (newCount === '0' ? 1 : 0);
  return body.flatMap((text) => {
    if (text.startsWith('\\')) return [];
    const line = { text, old: oldLine, new: newLine };
    if (!text.startsWith('+')) oldLine += 1;
    if (!text.startsWith('-')) newLine += 1;
    return [line];
  });
}

function fileSections(patch: string) {
  return patch.split(/(?=^diff --git )/m).flatMap((section) => {
    const [header, ...hunks] = section.split(/(?=^@@ )/m);
    if (!header || hunks.length === 0) return [];
    try {
      const file = processFile(header, { disableLineMatching: true });
      return file
        ? [{ header, hunks, path: file.name, oldPath: file.prevName }]
        : [];
    } catch {
      return [];
    }
  });
}

export function excerptPatch(patch: string, excerpt: Lines) {
  const { path, side, start, end } = excerpt;
  const [own, other] = side === 'new' ? ['+', '-'] : ['-', '+'];
  const inRange = (line: HunkLine) =>
    !line.text.startsWith(other) && line[side] >= start && line[side] <= end;
  const candidates = fileSections(patch)
    .filter(
      (file) =>
        (side === 'old' ? (file.oldPath ?? file.path) : file.path) === path,
    )
    .flatMap(({ header, hunks }) =>
      hunks.map((hunk) => {
        const lines = hunkLines(hunk);
        return { header, lines, shown: lines.filter(inRange) };
      }),
    )
    .filter(({ shown }) => shown.some((line) => line.text.startsWith(own)));
  const best = candidates.toSorted(
    (one, next) => next.shown.length - one.shown.length,
  )[0];
  const shown = best?.shown.slice(0, LONGEST_EXCERPT);
  const [first, last] = [shown?.[0], shown?.at(-1)];
  if (!best || !first || !last) return undefined;
  let from = best.lines.indexOf(first);
  while (best.lines[from - 1]?.text.startsWith(other)) from -= 1;
  let to = best.lines.indexOf(last);
  while (best.lines[to + 1]?.text.startsWith(other)) to += 1;
  const kept = best.lines.slice(from, to + 1);
  const count = (skipped: string) =>
    kept.filter((line) => !line.text.startsWith(skipped)).length;
  const [oldCount, newCount] = [count('+'), count('-')];
  const top = best.lines[from] ?? first;
  return {
    start: first[side],
    end: last[side],
    patch: `${best.header}@@ -${top.old - (oldCount === 0 ? 1 : 0)},${oldCount} +${top.new - (newCount === 0 ? 1 : 0)},${newCount} @@\n${kept.map((line) => line.text).join('\n')}\n`,
  };
}
