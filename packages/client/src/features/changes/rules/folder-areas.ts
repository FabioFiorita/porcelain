const AREAS = 16;
const AREA_FILES = 25;
const SMALL_AREA_FILES = 4;

export type FolderArea<File> = { folder: string; files: readonly File[] };

function folderOf(path: string) {
  return path.slice(0, Math.max(0, path.lastIndexOf('/')));
}

export function commonFolder(paths: readonly string[]): string {
  const [first, ...rest] = paths.map((path) => folderOf(path).split('/'));
  if (!first) return '';
  let length = first.length;
  for (const folders of rest) {
    let shared = 0;
    while (shared < length && folders[shared] === first[shared]) shared += 1;
    length = shared;
  }
  return first.slice(0, length).join('/');
}

export function withinFolder(path: string, folder: string) {
  return folder !== '' && path.startsWith(`${folder}/`)
    ? path.slice(folder.length + 1)
    : path;
}

function split<File extends { path: string }>({
  folder,
  files,
}: FolderArea<File>): FolderArea<File>[] {
  const children = new Map<string, File[]>();
  const direct: File[] = [];
  for (const file of files) {
    const [child = '', deeper] = withinFolder(file.path, folder).split('/');
    if (deeper === undefined) {
      direct.push(file);
      continue;
    }
    const kept = children.get(child);
    if (kept) kept.push(file);
    else children.set(child, [file]);
  }
  const areas: FolderArea<File>[] = [];
  for (const inside of children.values())
    if (inside.length < SMALL_AREA_FILES) direct.push(...inside);
    else areas.push(areaOf(inside));
  return direct.length > 0 ? [...areas, { folder, files: direct }] : areas;
}

function areaOf<File extends { path: string }>(
  files: readonly File[],
): FolderArea<File> {
  return { folder: commonFolder(files.map(({ path }) => path)), files };
}

export function folderAreas<File extends { path: string }>(
  files: readonly File[],
): readonly FolderArea<File>[] {
  if (files.length === 0) return [];
  let areas = [areaOf(files)];
  const whole = new Set<FolderArea<File>>();
  while (areas.length < AREAS) {
    const [largest] = areas
      .filter((area) => area.files.length > AREA_FILES && !whole.has(area))
      .sort((left, right) => right.files.length - left.files.length);
    if (!largest) break;
    const parts = split(largest);
    if (parts.length === 1) whole.add(largest);
    else areas = areas.flatMap((area) => (area === largest ? parts : [area]));
  }
  return areas;
}
