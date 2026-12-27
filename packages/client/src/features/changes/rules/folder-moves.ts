import { commonFolder, withinFolder } from './folder-areas.ts';

type MovedFile = { path: string; oldPath?: string | undefined };

type FolderMoves<File> = {
  root: string;
  groups: readonly {
    from: string;
    count: number;
    to: readonly { folder: string; files: readonly File[] }[];
  }[];
};

const parent = (path: string) => path.split('/').slice(0, -1).join('/');

function sharedMove(from: string, to: string) {
  const before = from.split('/');
  const after = to.split('/');
  while (
    from !== to &&
    before.length > 1 &&
    after.length > 1 &&
    before.at(-1) === after.at(-1)
  ) {
    before.pop();
    after.pop();
  }
  return { from: before.join('/'), to: after.join('/') };
}

function movedFolders<File extends MovedFile>(files: readonly File[]) {
  const moved = files.flatMap((file) => {
    if (file.oldPath === undefined || file.oldPath === file.path) return [];
    const from = parent(file.oldPath);
    const to = parent(file.path);
    const shared = sharedMove(from, to);
    return [{ file, from, to, move: `${shared.from}\0${shared.to}` }];
  });
  const groups = new Map<string, { from: string[]; to: string[] }>();
  for (const { from, to, move } of moved) {
    const group = groups.get(move) ?? { from: [], to: [] };
    group.from.push(`${from}/`);
    group.to.push(`${to}/`);
    groups.set(move, group);
  }
  return moved.map(({ file, from, to, move }) => {
    const group = groups.get(move);
    return {
      file,
      from: group ? commonFolder(group.from) : from,
      to: group ? commonFolder(group.to) : to,
    };
  });
}

export function folderMoves<File extends MovedFile>(
  files: readonly File[],
): FolderMoves<File> {
  const moved = movedFolders(files);
  const root = commonFolder(
    moved.flatMap(({ from, to }) => [`${from}/`, `${to}/`]),
  );
  const groups = new Map<string, Map<string, File[]>>();
  for (const { file, from, to } of moved) {
    const targets = groups.get(from) ?? new Map<string, File[]>();
    groups.set(from, targets);
    targets.set(to, [...(targets.get(to) ?? []), file]);
  }
  return {
    root,
    groups: [...groups]
      .map(([from, targets]) => ({
        from: withinFolder(from, root),
        count: [...targets.values()].reduce(
          (sum, { length }) => sum + length,
          0,
        ),
        to: [...targets]
          .map(([folder, inside]) => ({
            folder: withinFolder(folder, root),
            files: inside,
          }))
          .sort((left, right) => right.files.length - left.files.length),
      }))
      .sort((left, right) => right.count - left.count),
  };
}
