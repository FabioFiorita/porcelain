import type { EditedFile, FileEdit } from '../models/branch-edits.ts';
import { changesOnlyImports, importRows } from './import-rows.ts';
import { changedRuns, patchHunks, type PatchRun } from './patch-runs.ts';
import { testNames } from './test-names.ts';

const REPEATED_IN_FILES = 3;
const TELLING_CHARACTERS = 8;
const ORIGIN_LINES = 10;
const ORIGIN_SHARE = 0.6;
const COMMON_LINE_FILES = 12;

type ReadFile = {
  file: EditedFile;
  removed: string[];
  added: string[];
  onlyImports: boolean;
  runs: string[];
};

const trimmed = (lines: readonly string[]) =>
  lines.map((line) => line.trim()).filter((line) => line !== '');

const runKey = ({ removed, added }: PatchRun) =>
  `${trimmed(removed).join('\n')}\0${trimmed(added).join('\n')}`;

const telling = (lines: readonly string[]) =>
  trimmed(lines).filter(
    (line) => line.replace(/\W/g, '').length >= TELLING_CHARACTERS,
  );

function readFile(file: EditedFile): ReadFile {
  const hunks =
    file.content?.kind === 'text' ? patchHunks(file.content.patch) : [];
  const removed: string[] = [];
  const added: string[] = [];
  const runs: string[] = [];
  let onlyImports = hunks.length > 0;
  for (const hunk of hunks) {
    for (const row of hunk) {
      if (row.mark === '-') removed.push(row.text);
      if (row.mark === '+') added.push(row.text);
    }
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
  return { file, removed, added, onlyImports, runs };
}

function fileSets(entries: Iterable<readonly [string, readonly string[]]>) {
  const sets = new Map<string, Set<string>>();
  for (const [path, keys] of entries)
    for (const key of keys) {
      const paths = sets.get(key);
      if (paths) paths.add(path);
      else sets.set(key, new Set([path]));
    }
  return sets;
}

function originOf(
  read: ReadFile,
  removedIn: ReadonlyMap<string, ReadonlySet<string>>,
): FileEdit['origin'] {
  if (read.file.status !== 'added') return undefined;
  const lines = telling(read.added);
  if (lines.length < ORIGIN_LINES) return undefined;
  const shared = new Map<string, number>();
  for (const line of lines) {
    const sources = removedIn.get(line);
    if (!sources || sources.size > COMMON_LINE_FILES) continue;
    for (const path of sources) shared.set(path, (shared.get(path) ?? 0) + 1);
  }
  const [best] = [...shared].sort((left, right) => right[1] - left[1]);
  return best && best[1] / lines.length >= ORIGIN_SHARE
    ? { path: best[0], lines: best[1], of: lines.length }
    : undefined;
}

function editOf(
  { file, onlyImports, runs }: ReadFile,
  runIn: ReadonlyMap<string, ReadonlySet<string>>,
): FileEdit['edit'] {
  if (file.sameContent) return 'none';
  if (file.status !== 'modified' && file.status !== 'renamed') return 'edited';
  if (onlyImports) return 'imports';
  const repeated =
    runs.length > 0 &&
    runs.every((run) => (runIn.get(run)?.size ?? 0) >= REPEATED_IN_FILES);
  return repeated ? 'repeated' : 'edited';
}

export function describeEdits(files: readonly EditedFile[]): FileEdit[] {
  const reads = files.map(readFile);
  const changedInPlace = reads.filter(
    ({ file }) => file.status === 'modified' || file.status === 'renamed',
  );
  const runIn = fileSets(
    changedInPlace.map(({ file, runs }) => [file.path, runs]),
  );
  const removedIn = fileSets(
    reads.map(({ file, removed }) => [file.path, telling(removed)]),
  );
  const names = reads.map(({ removed, added }) => ({
    removed: testNames(removed),
    added: testNames(added),
  }));
  const nameNowIn = new Map(
    reads.flatMap(({ file }, index) =>
      (names[index]?.added ?? []).map((name) => [name, file.path] as const),
    ),
  );
  return reads.map((read, index) => {
    const { file, removed, added } = read;
    const known = file.sameContent || file.content?.kind === 'text';
    const kept = new Set(names[index]?.added);
    return {
      path: file.path,
      added: known ? added.length : undefined,
      removed: known ? removed.length : undefined,
      edit: editOf(read, runIn),
      origin: originOf(read, removedIn),
      removedTests: [...new Set(names[index]?.removed)]
        .filter((name) => !kept.has(name))
        .map((name) => ({ name, nowIn: nameNowIn.get(name) })),
      addedTests: kept.size,
    };
  });
}
