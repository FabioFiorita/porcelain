import type { FileFindMatch } from '../rules/find-in-text';

const MATCH_MARGIN = 6;

export function revealFileMatch(host: HTMLElement, match: FileFindMatch) {
  const line = host.shadowRoot?.querySelector<HTMLElement>(
    `[data-line="${match.line}"]`,
  );
  const viewport = line?.closest<HTMLElement>('[data-code]');
  if (!line || !viewport || viewport.clientWidth === 0) return false;
  if (viewport.scrollWidth <= viewport.clientWidth) return true;

  const range = matchRange(line, match);
  if (!range) return false;
  const hit = range.getBoundingClientRect();
  const bounds = viewport.getBoundingClientRect();
  const gutter = viewport.querySelector<HTMLElement>('[data-gutter]');
  const left = bounds.left + (gutter?.offsetWidth ?? 0) + MATCH_MARGIN;
  const right = bounds.left + viewport.clientWidth - MATCH_MARGIN;
  if (hit.left < left || hit.width > right - left) {
    viewport.scrollLeft =
      hit.right + viewport.scrollLeft <= right
        ? 0
        : viewport.scrollLeft + hit.left - left;
  } else if (hit.right > right) {
    viewport.scrollLeft += hit.right - right;
  }
  return true;
}

function matchRange(line: HTMLElement, { column, length }: FileFindMatch) {
  const range = document.createRange();
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  let offset = 0;
  for (
    let text = walker.nextNode();
    text instanceof Text;
    text = walker.nextNode()
  ) {
    const end = offset + text.length;
    if (column >= offset && column < end) range.setStart(text, column - offset);
    if (column + length <= end) {
      range.setEnd(text, column + length - offset);
      return range;
    }
    offset = end;
  }
  return undefined;
}
