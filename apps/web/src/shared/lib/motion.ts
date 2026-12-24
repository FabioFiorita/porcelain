import { pageRoot } from '@/components/ui/page-root';

const KEYBOARD_MS = 400;
const PRESS_MS = 1000;

let keyAt = -Infinity;
let pressAt = -Infinity;
const leaving = new Map<HTMLElement, DOMRect | undefined>();

if (typeof window !== 'undefined') {
  const options = { capture: true, passive: true };
  window.addEventListener(
    'keydown',
    () => {
      keyAt = performance.now();
    },
    options,
  );
  window.addEventListener(
    'pointerdown',
    () => {
      pressAt = performance.now();
      for (const element of leaving.keys())
        leaving.set(element, element.getBoundingClientRect());
    },
    options,
  );
}

const usingKeyboard = () => performance.now() - keyAt < KEYBOARD_MS;
const pressed = () => pressAt > keyAt && performance.now() - pressAt < PRESS_MS;

function timing(element: Element, token: 'fast' | 'base' | 'slow') {
  const style = getComputedStyle(element);
  const duration = Number.parseFloat(
    style.getPropertyValue(`--transition-duration-${token}`),
  );
  return duration
    ? { duration, easing: style.getPropertyValue('--ease-out') }
    : undefined;
}

export function arriveOnPress(element: HTMLElement | null | undefined) {
  if (!element || !pressed()) return;
  const slow = timing(element, 'slow');
  if (slow)
    element.animate(
      [{ opacity: 0.35, transform: 'translateY(4px)' }, { opacity: 1 }],
      slow,
    );
}

export function leaveOnPress(element: HTMLElement | null) {
  if (!element) return;
  leaving.set(element, undefined);
  return () => {
    const place = element.closest('[data-leaving-from]');
    const seen = leaving.get(element);
    leaving.delete(element);
    if (!place || !seen || !pressed()) return;
    const { top, left, width, height } = seen;
    queueMicrotask(() => {
      if (element.isConnected || !place.isConnected) return;
      const fast = timing(place, 'fast');
      if (!fast) return;
      const layer = document.createElement('div');
      layer.inert = true;
      layer.setAttribute('aria-hidden', 'true');
      layer.style.cssText = `position:fixed;top:${top}px;left:${left}px;width:${width}px;height:${height}px;pointer-events:none`;
      layer.append(element);
      pageRoot()?.append(layer);
      void layer
        .animate([{ opacity: 1 }, { opacity: 0 }], fast)
        .finished.finally(() => layer.remove());
    });
  };
}

const LIMIT = 200;

export type Places = ReadonlyMap<Element, DOMRect>;

export function placesIn(container: Element | null): Places | null {
  if (!container || usingKeyboard()) return null;
  const rows = [...container.children];
  if (rows.length > LIMIT) return null;
  const from = container.getBoundingClientRect();
  return new Map(
    rows.map((row) => {
      const { x, y, width, height } = row.getBoundingClientRect();
      return [row, new DOMRect(x - from.x, y - from.y, width, height)];
    }),
  );
}

const gliding = new WeakMap<Element, Animation>();

export function glide(container: Element | null, before: Places | null) {
  if (!container || !before) return;
  const rows = [...container.children];
  if (!rows.some((row) => before.has(row))) return;
  const base = timing(container, 'base');
  if (!base) return;
  for (const row of rows) gliding.get(row)?.cancel();
  const from = container.getBoundingClientRect();
  const moves = rows.flatMap((row): [Element, Keyframe[]][] => {
    const { x, y } = row.getBoundingClientRect();
    const was = before.get(row);
    if (!was) return [[row, [{ opacity: 0 }, { opacity: 1 }]]];
    const byX = was.x - (x - from.x);
    const byY = was.y - (y - from.y);
    if (Math.abs(byX) < 1 && Math.abs(byY) < 1) return [];
    return [
      [
        row,
        [
          { transform: `translate(${byX}px, ${byY}px)` },
          { transform: 'translate(0, 0)' },
        ],
      ],
    ];
  });
  for (const [row, frames] of moves)
    gliding.set(row, row.animate(frames, base));
}
