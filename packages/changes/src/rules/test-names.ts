const NAME_LENGTH = 300;
const NAMES: readonly RegExp[] = [
  /(?<![.\w$])(?:it|test)(?:\.\w+)*(?:\((?:[^()]|\([^()]*\))*\))?\(\s*(['"`])((?:\\.|(?!\1)[^\\])+)\1/g,
  /^\s*(?:async\s+)?(def)\s+(test_\w+)/gm,
  /^(func)\s+(Test\w+)\(/gm,
];

export function testNames(lines: readonly string[]): string[] {
  const text = lines.join('\n');
  return NAMES.flatMap((pattern) =>
    [...text.matchAll(pattern)].map((match) =>
      (match[2] ?? '').replace(/\s+/g, ' ').slice(0, NAME_LENGTH),
    ),
  );
}
