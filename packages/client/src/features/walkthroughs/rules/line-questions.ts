import type { WalkthroughExcerpt } from '@porcelain/contracts/walkthroughs';
import {
  developerTurns,
  type Conversation,
  type DeveloperMessage,
} from './conversations.ts';

const MAX_QUESTION = 8000;
const QUOTED_LINES = 40;
const INDENT = '    ';

type AskedLines = {
  readonly path: string;
  readonly side: WalkthroughExcerpt['side'];
  readonly start: number;
  readonly end: number;
};

export function lineQuestion(
  input: AskedLines & { readonly code: string; readonly text: string },
) {
  const { path, side, start, end } = input;
  const old = side === 'old' ? 'old ' : '';
  const span = start === end ? `line ${start}` : `lines ${start}-${end}`;
  const head = `\`${path}\`, ${old}${span}:\n\n`;
  const text = `\n\n${input.text.trim()}`;
  const code = input.code
    .split('\n')
    .slice(0, QUOTED_LINES)
    .map((line) => `${INDENT}${line}`)
    .join('\n')
    .slice(0, Math.max(0, MAX_QUESTION - head.length - text.length));
  return `${head}${code}${text}`.slice(0, MAX_QUESTION);
}

export type LineQuestion = AskedLines & { readonly text: string };

export function askedLines(message: string): LineQuestion | undefined {
  const asked =
    /^`([^`]+)`, (old )?lines? (\d+)(?:-(\d+))?:\n\n((?: {4}[^\n]*\n)+)\n([^]+)$/.exec(
      message,
    );
  if (!asked) return undefined;
  const start = Number(asked[3]);
  return {
    path: asked[1]!,
    side: asked[2] ? 'old' : 'new',
    start,
    end: asked[4] ? Number(asked[4]) : start,
    text: asked[6]!,
  };
}

function holdsLine(
  patch: string,
  side: WalkthroughExcerpt['side'],
  line: number,
) {
  const counted = side === 'old' ? '-' : '+';
  let current: number | undefined;
  for (const row of patch.split('\n')) {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(row);
    if (hunk) current = Number(side === 'old' ? hunk[1] : hunk[2]);
    else if (
      current !== undefined &&
      (row.startsWith(' ') || row.startsWith(counted))
    ) {
      if (current === line) return true;
      current += 1;
    }
  }
  return false;
}

export function excerptShowing(
  excerpts: readonly WalkthroughExcerpt[],
  asked: AskedLines,
) {
  const index = excerpts.findIndex(
    (excerpt) =>
      excerpt.path === asked.path &&
      holdsLine(excerpt.patch, asked.side, asked.end),
  );
  return index === -1 ? undefined : index;
}

type Turn = ReturnType<typeof developerTurns>[number];
export type LineTurn = Turn & { readonly asked: LineQuestion };

export function stepTurns(
  excerpts: readonly WalkthroughExcerpt[],
  conversations: readonly Conversation[],
) {
  const onLines = excerpts.map((): LineTurn[] => []);
  const below: Turn[] = [];
  for (const turn of conversations.flatMap(developerTurns)) {
    const asked = askedLines(turn.message.text);
    const shown = asked && excerptShowing(excerpts, asked);
    if (asked && shown !== undefined) onLines[shown]!.push({ ...turn, asked });
    else below.push(turn);
  }
  return { onLines, below };
}

export function askedText(message: Pick<DeveloperMessage, 'text'>) {
  return askedLines(message.text)?.text ?? message.text;
}
