import type { Change } from './changes.ts';
import { basename } from './review.ts';

function parent(path: string) {
  return path.split('/').slice(0, -1).join('/');
}

function folderEndings(path: string) {
  const folders = path.split('/').slice(0, -1);
  return folders.map((_, index) => folders.slice(-(index + 1)).join('/'));
}

export function sameNameFolders(
  paths: Iterable<string>,
): ReadonlyMap<string, string> {
  const distinct = [...new Set(paths)];
  const uses = new Map<string, number>();
  const use = (ending: string) => uses.set(ending, (uses.get(ending) ?? 0) + 1);
  for (const path of distinct) {
    const name = basename(path);
    use(name);
    for (const folder of folderEndings(path)) use(`${folder}/${name}`);
  }
  return new Map(
    distinct.flatMap((path) => {
      const name = basename(path);
      const folders = parent(path);
      if (uses.get(name) === 1 || folders === '') return [];
      const shortest = folderEndings(path).find(
        (folder) => uses.get(`${folder}/${name}`) === 1,
      );
      return [[path, shortest ?? folders] as const];
    }),
  );
}

export function renamedFrom(
  comparisons: readonly Change[],
): string | undefined {
  for (const change of comparisons)
    if ('kind' in change && change.kind === 'renamed' && change.oldPath)
      return change.oldPath;
  return undefined;
}

export function earlierName(oldPath: string, path: string) {
  if (parent(oldPath) === parent(path)) return `was ${basename(oldPath)}`;
  if (basename(oldPath) !== basename(path)) return `was ${oldPath}`;
  return `was in ${parent(oldPath) || 'the project folder'}`;
}
