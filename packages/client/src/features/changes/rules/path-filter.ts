export function matchesFilter(path: string, filter: string) {
  const wanted = filter.trim().toLowerCase();
  return wanted === '' || path.toLowerCase().includes(wanted);
}
