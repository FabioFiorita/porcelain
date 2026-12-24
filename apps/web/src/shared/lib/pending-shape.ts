import { PENDING_SHAPE_DELAY_MS } from '@/config/limits';

const HANDOVER_MS = 60;

let previous: {
  startedAt: number;
  endedAt: number;
  arrival: Animation | undefined;
} = { startedAt: 0, endedAt: -Infinity, arrival: undefined };

function arrive(place: Element | null) {
  if (!place) return undefined;
  const style = getComputedStyle(place);
  const duration = Number.parseFloat(
    style.getPropertyValue('--transition-duration-slow'),
  );
  if (!duration) return undefined;
  return place.animate([{ opacity: 0.35 }, { opacity: 1 }], {
    duration,
    easing: style.getPropertyValue('--ease-out'),
  });
}

export function pendingShape(element: HTMLElement | null) {
  if (!element) return;
  const now = performance.now();
  const continues = now - previous.endedAt < HANDOVER_MS;
  const startedAt = continues ? previous.startedAt : now;
  if (continues) previous.arrival?.cancel();
  element.style.animationDelay = `${startedAt + PENDING_SHAPE_DELAY_MS - now}ms`;
  const place = element.parentElement;
  return () => {
    const endedAt = performance.now();
    previous = {
      startedAt,
      endedAt,
      arrival:
        endedAt - startedAt > PENDING_SHAPE_DELAY_MS
          ? arrive(place)
          : undefined,
    };
  };
}
