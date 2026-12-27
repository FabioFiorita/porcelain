export const tabRoots = ['walkthrough', 'changes', 'files', 'history'] as const;

export type TabRoot = (typeof tabRoots)[number];

export function tabHref<T extends TabRoot>(root: T) {
  return `/(tabs)/(${root})/${root}` as const;
}

export function landingHref(
  tab: TabRoot,
  file: { workspace: string; path: string } | undefined,
) {
  if (tab !== 'files' || !file) return tabHref(tab);
  const params = [
    `path=${encodeURIComponent(file.path)}`,
    `workspace=${encodeURIComponent(file.workspace)}`,
  ];
  return `/(tabs)/(files)/file?${params.join('&')}` as const;
}

export function tabRootPath(path: string): string {
  const match = /^(?:[a-z.]+:\/\/)?\/?([a-z-]+)(\?.*)?$/.exec(path);
  const root = tabRoots.find((tab) => tab === match?.[1]);
  return root ? `${tabHref(root)}${match?.[2] ?? ''}` : path;
}
