const ESCAPES = new Map([
  [7, '\\a'],
  [8, '\\b'],
  [9, '\\t'],
  [10, '\\n'],
  [11, '\\v'],
  [12, '\\f'],
  [13, '\\r'],
  [34, '\\"'],
  [92, '\\\\'],
]);

export function quoteGitPath(path: string): string {
  const quoted = [...Buffer.from(path)]
    .map(
      (byte) =>
        ESCAPES.get(byte) ??
        (byte < 32 || byte > 126
          ? `\\${byte.toString(8).padStart(3, '0')}`
          : String.fromCharCode(byte)),
    )
    .join('');
  return quoted === path ? path : `"${quoted}"`;
}
