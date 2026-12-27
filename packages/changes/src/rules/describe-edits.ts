import type { EditedFile, FileEdit } from '../models/branch-edits.ts';
import { changesOnlyImports, importRows } from './import-rows.ts';
import { changedRuns, patchHunks, type PatchRun } from './patch-runs.ts';

const REPEATED_IN_FILES = 3;

type ReadFile = { file: EditedFile; onlyImports: boolean; runs: string[] };

const trimmed = (lines: readonly string[]) =>
  lines.map((line) => line.trim()).filter((line) => line !== '');

const runKey = ({ removed, added }: PatchRun) =>
  `${trimmed(removed).join('\n')}\0${trimmed(added).join('\n')}`;

const changedInPlace = ({ status }: EditedFile) =>
  status === 'modified' || status === 'renamed';

function readFile(file: EditedFile): ReadFile {
  const hunks =
    file.content?.kind === 'text' ? patchHunks(file.content.patch) : [];
  const runs: string[] = [];
  let onlyImports = hunks.length > 0;
  for (const hunk of hunks) {
    const imports = importRows(file.path, hunk);
    if (changesOnlyImports(file.path, hunk, imports)) continue;
    onlyImports = false;
    const code = hunk.map((row, index) =>
      imports.has(index) ? { ...row, mark: ' ' as const } : row,
    );
    runs.push(
      ...changedRuns(code)
        .map(runKey)
        .filter((key) => key !== '\0'),
    );
  }
  return { file, onlyImports, runs };
}

export function describeEdits(
  files: readonly EditedFile[],
): ReadonlyMap<string, FileEdit> {
  const reads = files.map(readFile);
  const filesWith = new Map<string, number>();
  for (const { file, runs } of reads)
    if (changedInPlace(file))
      for (const run of new Set(runs))
        filesWith.set(run, (filesWith.get(run) ?? 0) + 1);
  const editOf = ({ file, onlyImports, runs }: ReadFile): FileEdit => {
    if (file.sameContent) return 'none';
    if (!changedInPlace(file)) return 'edited';
    if (onlyImports) return 'imports';
    const repeated =
      runs.length > 0 &&
      runs.every((run) => (filesWith.get(run) ?? 0) >= REPEATED_IN_FILES);
    return repeated ? 'repeated' : 'edited';
  };
  return new Map(reads.map((read) => [read.file.path, editOf(read)]));
}
