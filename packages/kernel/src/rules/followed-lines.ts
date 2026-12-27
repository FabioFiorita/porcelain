export type LineSpan = { readonly start: number; readonly end: number };
export type QuotedLines = LineSpan & {
  readonly text: string;
  readonly unique?: boolean | undefined;
};

const TELLING_CHARACTERS = 12;

const linesOf = (contents: string) => contents.split(/\r?\n/);

function isAt(lines: readonly string[], quoted: string[], start: number) {
  return quoted.every((line, index) => lines[start - 1 + index] === line);
}

function onlyPlace(
  lines: readonly string[],
  quoted: string[],
): LineSpan | undefined {
  if (quoted.join('').replace(/\s/g, '').length < TELLING_CHARACTERS)
    return undefined;
  let found: LineSpan | undefined;
  for (let start = 1; start + quoted.length - 1 <= lines.length; start += 1) {
    if (!isAt(lines, quoted, start)) continue;
    if (found) return undefined;
    found = { start, end: start + quoted.length - 1 };
  }
  return found;
}

export function areUniqueLines(contents: string, quote: QuotedLines): boolean {
  const place = onlyPlace(linesOf(contents), quote.text.split('\n'));
  return place?.start === quote.start && place.end === quote.end;
}

export function followedLines(
  contents: string,
  quote: QuotedLines,
): LineSpan | undefined {
  const lines = linesOf(contents);
  const quoted = quote.text.split('\n');
  const { start, end } = quote;
  if (
    start >= 1 &&
    end - start + 1 === quoted.length &&
    isAt(lines, quoted, start)
  )
    return { start, end };
  return quote.unique ? onlyPlace(lines, quoted) : undefined;
}
