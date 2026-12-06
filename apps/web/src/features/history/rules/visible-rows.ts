export type RowWindow = { readonly start: number; readonly end: number };

export function visibleRows({
  count,
  rowHeight,
  listTop,
  viewportHeight,
  overscan,
}: {
  count: number;
  rowHeight: number;
  listTop: number;
  viewportHeight: number;
  overscan: number;
}): RowWindow {
  const first =
    Math.floor((Math.floor(-listTop / rowHeight) - overscan) / overscan) *
    overscan;
  const last =
    Math.ceil(
      (Math.ceil((viewportHeight - listTop) / rowHeight) + overscan) / overscan,
    ) * overscan;
  const start = Math.min(Math.max(first, 0), count);
  return { start, end: Math.min(Math.max(last, start), count) };
}

export function mountedRows(
  { start, end }: RowWindow,
  anchor: number,
  count: number,
): number[] {
  const indices = new Set<number>();
  for (let index = start; index < end; index += 1) indices.add(index);
  if (anchor >= 0)
    for (const index of [anchor - 1, anchor, anchor + 1])
      if (index >= 0 && index < count) indices.add(index);
  return [...indices].toSorted((left, right) => left - right);
}
