import { type Change, changePath } from './changes.ts';

function commitFileKind(change: Change) {
  if (change.scope === 'untracked') return 'added';
  return change.scope === 'unmerged' ? 'conflict' : change.kind;
}

export function commitFiles(changes: readonly Change[]) {
  const files = new Map<
    string,
    { path: string; paths: string[]; kind: string }
  >();
  for (const change of changes) {
    const path = changePath(change);
    if (!files.has(path))
      files.set(path, {
        path,
        paths: [path],
        kind: commitFileKind(change),
      });
  }
  return [...files.values()];
}
