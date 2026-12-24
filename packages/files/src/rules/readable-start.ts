const LONGEST_LINE = 10_000;

export function readableStart(text: string): string {
  const lines = text.split('\n');
  const long = lines.findIndex((line) => line.length > LONGEST_LINE);
  return long === -1
    ? text.slice(0, text.lastIndexOf('\n') + 1)
    : [...lines.slice(0, long), lines[long]?.slice(0, LONGEST_LINE) ?? ''].join(
        '\n',
      );
}
