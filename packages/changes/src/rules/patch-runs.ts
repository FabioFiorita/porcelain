type PatchRow = { mark: ' ' | '+' | '-'; text: string };
export type PatchHunk = readonly PatchRow[];
export type PatchRun = { removed: readonly string[]; added: readonly string[] };

export function patchHunks(patch: string): PatchHunk[] {
  const hunks: PatchRow[][] = [];
  let hunk: PatchRow[] | undefined;
  for (const line of patch.split('\n')) {
    if (line.startsWith('@@ ')) {
      hunk = [];
      hunks.push(hunk);
      continue;
    }
    const mark = line[0];
    if (hunk && (mark === ' ' || mark === '+' || mark === '-'))
      hunk.push({ mark, text: line.slice(1) });
  }
  return hunks;
}

export function changedRuns(hunk: PatchHunk): PatchRun[] {
  const runs: { removed: string[]; added: string[] }[] = [];
  let run: { removed: string[]; added: string[] } | undefined;
  for (const { mark, text } of hunk) {
    if (mark === ' ') {
      run = undefined;
      continue;
    }
    if (!run) {
      run = { removed: [], added: [] };
      runs.push(run);
    }
    (mark === '+' ? run.added : run.removed).push(text);
  }
  return runs;
}
