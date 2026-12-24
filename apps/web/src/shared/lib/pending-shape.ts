import { PENDING_SHAPE_DELAY_MS } from '@/config/limits';

const HANDOVER_MS = 200;
const ARRIVING = '[data-arriving-code]';

type Shown = {
  startedAt: number;
  endedAt: number;
  continued: boolean;
  arrivals: Animation[];
};

let endingNow: Shown | undefined;
let previous: Shown = {
  startedAt: 0,
  endedAt: -Infinity,
  continued: false,
  arrivals: [],
};

function arrive(places: readonly Element[]) {
  return places.flatMap((place) => {
    const style = getComputedStyle(place);
    const duration = Number.parseFloat(
      style.getPropertyValue('--transition-duration-slow'),
    );
    if (!duration) return [];
    return [
      place.animate([{ opacity: 0.35 }, { opacity: 1 }], {
        duration,
        easing: style.getPropertyValue('--ease-out'),
      }),
    ];
  });
}

function follow(
  element: HTMLElement,
  arriving: (place: Element) => readonly Element[],
) {
  const now = performance.now();
  const continues = now - previous.endedAt < HANDOVER_MS;
  const startedAt = continues ? previous.startedAt : now;
  if (continues) {
    previous.continued = true;
    for (const arrival of previous.arrivals) arrival.cancel();
  }
  element.style.animationDelay = `${startedAt + PENDING_SHAPE_DELAY_MS - now}ms`;
  const place = element.parentElement;
  return () => {
    const endedAt = performance.now();
    const together = endingNow ?? {
      startedAt,
      endedAt,
      continued: false,
      arrivals: [],
    };
    together.startedAt = Math.min(together.startedAt, startedAt);
    if (!endingNow) {
      endingNow = together;
      previous = together;
      queueMicrotask(() => {
        endingNow = undefined;
      });
    }
    if (!place || endedAt - startedAt <= PENDING_SHAPE_DELAY_MS) return;
    queueMicrotask(() => {
      if (!together.continued)
        together.arrivals.push(...arrive(arriving(place)));
    });
  };
}

export function pendingShape(element: HTMLElement | null) {
  if (element) return follow(element, (place) => [place]);
}

export function pendingCode(element: HTMLElement | null) {
  if (!element) return;
  const already = new Set(element.parentElement?.querySelectorAll(ARRIVING));
  return follow(element, (place) =>
    [...place.querySelectorAll(ARRIVING)].filter((code) => !already.has(code)),
  );
}

export function arrivingCode(element: HTMLElement | null) {
  element?.setAttribute('data-arriving-code', '');
}
