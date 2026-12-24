import type {
  ReadChangeDiffsRequest,
  ReadChangeDiffsResponse,
  ReadChangesResponse,
  ReadCommitFilesResponse,
} from '@porcelain/contracts/changes';

export type ChangesScope = { projectId: string; worktreeId: string };
export type Change =
  ReadChangesResponse['changes'][number]['comparisons'][number];
export type ChangeSelection =
  ReadChangeDiffsResponse['diffs'][number]['selection'];
export type DiffContent = ReadChangeDiffsResponse['diffs'][number]['content'];
export type ExpectedFile = ReadChangeDiffsRequest['expectedFiles'][number];
export type CommitFile = ReadCommitFilesResponse['files'][number];

export function changePath(change: Change) {
  return 'path' in change
    ? change.path
    : (change.newPath ?? change.oldPath ?? '');
}

export function comparisonScope(change: Change) {
  return change.scope === 'untracked' ? 'unstaged' : change.scope;
}

export function changeNote(status: string, oldPath: string | undefined) {
  return status === 'renamed' && oldPath ? `renamed from ${oldPath}` : status;
}

export function comparisonNote(change: Change) {
  if (change.scope === 'unmerged') return `conflict: ${change.conflict}`;
  const kind =
    change.scope === 'untracked'
      ? 'added'
      : changeNote(change.kind, change.oldPath);
  return `${comparisonScope(change)}, ${kind}`;
}

export function selectionKey(selection: ChangeSelection) {
  return `${selection.scope}\n${selection.oldPath}\n${selection.newPath}`;
}
