type Rectangle = { x: number; y: number; width: number; height: number };
type WindowState = { bounds: Rectangle; maximized: boolean };

function shared(start: number, length: number, from: number, size: number) {
  return Math.max(
    0,
    Math.min(start + length, from + size) - Math.max(start, from),
  );
}

function visibleArea(bounds: Rectangle, display: Rectangle): number {
  return (
    shared(bounds.x, bounds.width, display.x, display.width) *
    shared(bounds.y, bounds.height, display.y, display.height)
  );
}

function within(start: number, length: number, from: number, size: number) {
  return Math.max(from, Math.min(start, from + size - length));
}

export function restoreWindowBounds(
  state: WindowState | undefined,
  displays: readonly Rectangle[],
  minimum: { width: number; height: number },
): WindowState | undefined {
  if (state === undefined) return undefined;
  const { bounds } = state;
  if (bounds.width < minimum.width || bounds.height < minimum.height)
    return undefined;
  const [display] = displays
    .filter((candidate) => visibleArea(bounds, candidate) > 0)
    .toSorted((a, b) => visibleArea(bounds, b) - visibleArea(bounds, a));
  if (display === undefined) return undefined;
  const width = Math.min(bounds.width, display.width);
  const height = Math.min(bounds.height, display.height);
  return {
    bounds: {
      x: within(bounds.x, width, display.x, display.width),
      y: within(bounds.y, height, display.y, display.height),
      width,
      height,
    },
    maximized: state.maximized,
  };
}
