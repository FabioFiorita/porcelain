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
