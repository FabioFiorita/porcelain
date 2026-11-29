type MeasuredNode = {
  getBoundingClientRect(): { left: number; right: number };
};

export function fileMatchClearance(
  token: MeasuredNode & {
    closest(selector: string):
      | (MeasuredNode & {
          querySelector(selector: string): MeasuredNode | null;
          scrollLeft: number;
        })
      | null;
  },
) {
  const code = token.closest('[data-code]');
  const gutter = code?.querySelector('[data-gutter]');
  if (!code || !gutter) throw new Error('The file viewport is missing.');
  const hit = token.getBoundingClientRect();
  return {
    left: hit.left - gutter.getBoundingClientRect().right,
    right: code.getBoundingClientRect().right - hit.right,
    scrollLeft: code.scrollLeft,
  };
}
