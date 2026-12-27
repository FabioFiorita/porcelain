export function matchingFolders<Folder extends { name: string }>(
  folders: readonly Folder[],
  query: string,
): readonly Folder[] {
  const wanted = query.toLocaleLowerCase();
  if (wanted === '') return folders;
  const matching = folders.map((folder) => ({
    folder,
    at: folder.name.toLocaleLowerCase().indexOf(wanted),
  }));
  return [
    ...matching.filter(({ at }) => at === 0),
    ...matching.filter(({ at }) => at > 0),
  ].map(({ folder }) => folder);
}
