import type { PatchHunk } from './patch-runs.ts';

const SCRIPT = /\.(?:[cm]?[jt]sx?|vue|svelte)$/i;
const SINGLE_LINE: readonly (readonly [RegExp, RegExp])[] = [
  [/\.py$/i, /^(?:import\s+[\w.]+|from\s+[\w.]+\s+import\s+[\w*]+)/],
  [/\.(?:java|kts?|swift|scala|groovy)$/i, /^import\s+[\w.@{}, *]+;?$/],
  [/\.rs$/i, /^(?:pub\s+)?use\s+[\w:{}, *]+;$/],
  [/\.cs$/i, /^using\s+[\w.= ]+;$/],
  [/\.(?:c|cc|cpp|h|hpp|m|mm)$/i, /^#(?:include|import)\s/],
];
const WHOLE =
  /^(?:import|export)\b[^;]*?['"][^'"]+['"](?:\s+with\s+\{.*\})?;?$/;
const REEXPORT = /^export\s+(?:type\s+)?[{*]/;
const OPENING = /^(import|export)\s+(?:type\s+)?(?:[\w$]+\s*,\s*)?\{[^}]*$/;
const NAME = /^(?:type\s+)?[\w$]+(?:\s+as\s+[\w$]+)?,?$/;
const CLOSING = /^\}\s*from\s*['"][^'"]+['"];?$/;

export function importRows(path: string, hunk: PatchHunk): ReadonlySet<number> {
  const found = new Set<number>();
  if (!SCRIPT.test(path)) {
    const line = SINGLE_LINE.find(([name]) => name.test(path))?.[1];
    if (line)
      for (const [index, row] of hunk.entries())
        if (line.test(row.text.trim())) found.add(index);
    return found;
  }
  for (const side of ['-', '+'] as const) {
    let names: number[] = [];
    let opened: string | undefined;
    const settle = (confirmed: boolean) => {
      if (confirmed) for (const index of names) found.add(index);
      names = [];
      opened = undefined;
    };
    for (const [index, row] of hunk.entries()) {
      if (row.mark !== ' ' && row.mark !== side) continue;
      const text = row.text.trim();
      if (text === '') continue;
      if (CLOSING.test(text)) {
        names.push(index);
        settle(true);
      } else if (OPENING.test(text)) {
        settle(false);
        opened = OPENING.exec(text)?.[1];
        names.push(index);
      } else if (NAME.test(text)) names.push(index);
      else {
        settle(false);
        if (
          WHOLE.test(text) &&
          (text.startsWith('import') || REEXPORT.test(text))
        )
          found.add(index);
      }
    }
    settle(opened === 'import');
  }
  return found;
}

export function changesOnlyImports(
  path: string,
  hunk: PatchHunk,
  rows: ReadonlySet<number> = importRows(path, hunk),
): boolean {
  return hunk.every(
    (row, index) =>
      row.mark === ' ' || row.text.trim() === '' || rows.has(index),
  );
}
