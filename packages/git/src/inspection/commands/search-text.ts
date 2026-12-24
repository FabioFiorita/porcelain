import { Effect } from 'effect';
import type { GitLimits } from '../../shared/dtos/git-limits.ts';
import { runInspection } from './run-inspection.ts';

type FoundFile = { path: string; lines: { line: number; text: string }[] };

export const searchText = Effect.fn('Git.searchText')(function* (
  checkout: string,
  text: string,
  limits: GitLimits,
) {
  const output = yield* runInspection(
    checkout,
    [
      'grep',
      '--untracked',
      '--no-recurse-submodules',
      '--no-color',
      '--no-column',
      '--no-heading',
      '--no-textconv',
      '--fixed-strings',
      '--ignore-case',
      '--line-number',
      '--null',
      '-I',
      '-e',
      text,
    ],
    limits,
    { search: true, maxBytes: limits.inspection.textSearchBytes },
  );
  return foundFiles(
    output.toString('utf8'),
    text.toLowerCase(),
    output.length >= limits.inspection.textSearchBytes,
    limits.inspection,
  );
});

function foundFiles(
  output: string,
  needle: string,
  cutOff: boolean,
  limits: GitLimits['inspection'],
): { files: FoundFile[]; complete: boolean } {
  const files = new Map<string, FoundFile>();
  let complete = !cutOff;
  let kept = 0;
  for (const row of output.split('\n').slice(0, -1)) {
    const pathEnd = row.indexOf('\0');
    const lineEnd = row.indexOf('\0', pathEnd + 1);
    const path = row.slice(0, pathEnd);
    const file = files.get(path) ?? { path, lines: [] };
    if (file.lines.length === limits.maxSearchLinesPerFile) {
      complete = false;
      continue;
    }
    if (kept === limits.maxSearchLines)
      return { files: [...files.values()], complete: false };
    file.lines.push({
      line: Number(row.slice(pathEnd + 1, lineEnd)),
      text: excerpt(row.slice(lineEnd + 1), needle, limits.searchLineLength),
    });
    files.set(path, file);
    kept += 1;
  }
  return { files: [...files.values()], complete };
}

function excerpt(row: string, needle: string, length: number) {
  const text = row.trim();
  const match = Math.max(0, text.toLowerCase().indexOf(needle));
  const start = match + needle.length <= length ? 0 : match - length / 4;
  return text.slice(start, start + length);
}
