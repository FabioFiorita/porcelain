type Measured = {
  scrollWidth: number;
  clientWidth: number;
  tagName: string;
  textContent: string | null;
  closest(selector: string): unknown;
};

export function overflowingContent(
  region: Measured & { querySelectorAll(selector: string): Iterable<Measured> },
) {
  return [region, ...region.querySelectorAll('*')]
    .filter(
      (element) =>
        element.clientWidth > 0 &&
        element.scrollWidth > element.clientWidth + 1 &&
        element.closest('[data-truncated], input, textarea') === null,
    )
    .map(
      (element) =>
        `${element.tagName}: ${(element.textContent ?? '').slice(0, 60)}`,
    );
}
