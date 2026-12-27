export function shownChangesText(shown: number, omitted: number | undefined) {
  if (!omitted) return undefined;
  const total = shown + omitted;
  return `${shown.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} changes shown`;
}
