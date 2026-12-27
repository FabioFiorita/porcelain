import type {
  WalkthroughExcerpt,
  WalkthroughStop,
} from '@porcelain/contracts/walkthroughs';
import { plainText, stopPaths } from './walkthrough.ts';

export type WalkthroughPicture = WalkthroughStop['pictures'][number];

const span = ({ start, end }: Pick<WalkthroughExcerpt, 'start' | 'end'>) =>
  start === end ? `line ${start}` : `lines ${start}–${end}`;

export function excerptLines(
  excerpt: Pick<WalkthroughExcerpt, 'side' | 'start' | 'end'>,
) {
  const lines = span(excerpt);
  return excerpt.side === 'old'
    ? `Old ${lines}`
    : `${lines.charAt(0).toUpperCase()}${lines.slice(1)}`;
}

export function stepFilesLabel(count: number) {
  if (count === 0) return 'Context, no code';
  return count === 1 ? '1 file' : `${count} files`;
}

export function nextStepLabel(stops: readonly WalkthroughStop[], step: number) {
  const next = stops[step];
  return next && `Next: ${plainText(next.title)}`;
}

export function continuesInStep(
  stops: readonly WalkthroughStop[],
  step: number,
  path: string,
) {
  const later = stops.findLastIndex((stop) => stopPaths(stop).includes(path));
  return later + 1 > step ? `Continues in step ${later + 1}` : undefined;
}
