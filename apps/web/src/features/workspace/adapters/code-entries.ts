import type { FileContents, FileDiffMetadata } from '@pierre/diffs';
import type { ReactNode } from 'react';
import type { SupportingSectionName } from '@porcelain/client/changes/rules';
import { contentVersion } from '@/shared/lib/pierre';

type CodeReview = {
  path: string;
  control: ReactNode;
  reviewed?: boolean;
  stale?: boolean;
  current?: boolean;
  fingerprint?: string | null;
};

export type CodeEntry =
  | {
      id: string;
      kind: 'diff';
      path: string;
      fileDiff: FileDiffMetadata;
      version: number;
      note?: string;
      section?: SupportingSectionName | undefined;
      current?: boolean;
      discardScope?: 'staged' | 'unstaged';
      review?: CodeReview;
    }
  | {
      id: string;
      kind: 'file';
      path: string;
      contents: string;
      version: number;
      note?: string;
      section?: SupportingSectionName | undefined;
      current?: boolean;
      discardScope?: 'staged' | 'unstaged';
      review?: CodeReview;
    };

export function fileEntry(
  id: string,
  path: string,
  contents: string,
  note?: string,
): CodeEntry {
  return {
    id,
    kind: 'file',
    path,
    contents,
    version: contentVersion(contents),
    ...(note ? { note } : {}),
  };
}

const SHOWN_LIMIT = 500;
const shownDiffs = new Map<string, FileDiffMetadata>();
const reopening = new WeakSet<FileDiffMetadata>();
const shownFiles = new Map<string, FileContents>();
const shownFileRevisions = { last: 0 };

function keepRecent<T>(shown: Map<string, T>, id: string, value: T) {
  shown.delete(id);
  shown.set(id, value);
  const [oldest] = shown.keys();
  if (shown.size > SHOWN_LIMIT && oldest !== undefined) shown.delete(oldest);
}

export function codeTarget(
  entry: CodeEntry,
):
  | { type: 'diff'; fileDiff: FileDiffMetadata }
  | { type: 'file'; file: FileContents } {
  if (entry.kind === 'diff') {
    const shown = shownDiffs.get(entry.id);
    if (shown && isSameDiff(shown, entry.fileDiff)) {
      keepRecent(shownDiffs, entry.id, shown);
      return { type: 'diff', fileDiff: shown };
    }
    if (shown && !shown.isPartial) reopening.add(entry.fileDiff);
    keepRecent(shownDiffs, entry.id, entry.fileDiff);
    return { type: 'diff', fileDiff: entry.fileDiff };
  }
  const shown = shownFiles.get(entry.id);
  if (shown?.name === entry.path && shown.contents === entry.contents) {
    keepRecent(shownFiles, entry.id, shown);
    return { type: 'file', file: shown };
  }
  const revision = shownFileRevisions.last + 1;
  if (!Number.isSafeInteger(revision))
    throw new Error('File highlighting exhausted its revision identifiers.');
  shownFileRevisions.last = revision;
  const file = {
    name: entry.path,
    contents: entry.contents,
    cacheKey: JSON.stringify([entry.id, entry.path, revision]),
  };
  keepRecent(shownFiles, entry.id, file);
  return { type: 'file', file };
}

export const isReopening = (diff: FileDiffMetadata) => reopening.has(diff);

export function reopenHiddenLines(
  diff: FileDiffMetadata,
  view: { prepareForEditing(): Promise<void> },
) {
  if (!diff.isPartial || !reopening.has(diff)) return;
  void view
    .prepareForEditing()
    .catch(() => undefined)
    .finally(() => reopening.delete(diff));
}

export function shownDiff(entry: Extract<CodeEntry, { kind: 'diff' }>) {
  const shown = shownDiffs.get(entry.id);
  return shown && isSameDiff(shown, entry.fileDiff) ? shown : entry.fileDiff;
}

function isSameDiff(shown: FileDiffMetadata, next: FileDiffMetadata) {
  if (next.cacheKey === undefined) return false;
  return (
    shown.cacheKey === next.cacheKey ||
    (!shown.isPartial && shown.cacheKey === `${next.cacheKey}:hydrated`)
  );
}

export type LineCounts = { additions: number; deletions: number };

export function lineCountsText({ additions, deletions }: LineCounts) {
  return [
    ...(additions > 0 ? [`+${additions}`] : []),
    ...(deletions > 0 ? [`−${deletions}`] : []),
  ].join(' ');
}

export function lineCounts(
  entries: readonly CodeEntry[],
): ReadonlyMap<string, LineCounts> {
  const counts = new Map<string, LineCounts>();
  for (const entry of entries) {
    const sum = counts.get(entry.path) ?? { additions: 0, deletions: 0 };
    const count = entryLineCounts(entry);
    sum.additions += count.additions;
    sum.deletions += count.deletions;
    counts.set(entry.path, sum);
  }
  return counts;
}

export function entryLineCounts(entry: CodeEntry): LineCounts {
  if (entry.kind === 'file')
    return {
      additions: entry.contents
        .split('\n')
        .filter((line, index, lines) => index < lines.length - 1 || line)
        .length,
      deletions: 0,
    };
  return entry.fileDiff.hunks.reduce(
    (counts, hunk) => ({
      additions: counts.additions + hunk.additionLines,
      deletions: counts.deletions + hunk.deletionLines,
    }),
    { additions: 0, deletions: 0 },
  );
}
