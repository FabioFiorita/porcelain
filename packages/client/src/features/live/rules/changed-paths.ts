function folded(path: string) {
  return path.normalize('NFC').toLowerCase();
}

function contains(directory: string, path: string) {
  return directory === '' || path.startsWith(`${directory}/`);
}

export function changesRead(
  read: { readonly surface: string; readonly paths: readonly string[] },
  changed: readonly string[],
) {
  const paths = changed.map(folded);
  return read.paths
    .map(folded)
    .some((shown) =>
      paths.some(
        (path) =>
          path === shown ||
          contains(path, shown) ||
          (read.surface === 'directory' && contains(shown, path)),
      ),
    );
}
