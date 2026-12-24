interface Token {
  readonly text: string;
  readonly color?: string;
}

const grammar =
  /(?<keyword>\b(?:export|interface|async|function|const|return|await)\b)|(?<type>\b(?:string|Date|Note)\b)|(?<call>\b\w+(?=\())|(?<number>\b\d+\b)|(?<mark>[{}()[\];:.,?=]+)/g;

const colors: Record<string, string> = {
  keyword: 'var(--syn-kw)',
  type: 'var(--syn-ty)',
  call: 'var(--syn-fn)',
  number: 'var(--syn-ty)',
  mark: 'var(--syn-punct)',
};

/* Colors the few words the made-up change uses, with the app's own code colors. */
export function highlight(line: string): readonly Token[] {
  const tokens: Token[] = [];
  let end = 0;
  for (const match of line.matchAll(grammar)) {
    const name = Object.entries(match.groups ?? {}).find(([, text]) => text)?.[0];
    if (match.index > end) tokens.push({ text: line.slice(end, match.index) });
    tokens.push({ text: match[0], ...(name && { color: colors[name] }) });
    end = match.index + match[0].length;
  }
  return [...tokens, { text: line.slice(end) }];
}
