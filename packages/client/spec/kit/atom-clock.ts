import { vi } from 'vite-plus/test';
import { AtomRegistry } from 'effect/reactivity';

export function createAtomClock() {
  vi.useFakeTimers();
  const registry = AtomRegistry.make({
    scheduleTask: (task) => {
      const timer = setTimeout(task, 0);
      return () => clearTimeout(timer);
    },
  });
  return {
    registry,
    advance: (milliseconds: number) =>
      vi.advanceTimersByTimeAsync(milliseconds),
    dispose() {
      registry.dispose();
      vi.useRealTimers();
    },
  };
}

export async function passingTime(
  work: (advance: (milliseconds: number) => Promise<unknown>) => Promise<void>,
) {
  vi.useFakeTimers();
  try {
    await work((milliseconds) => vi.advanceTimersByTimeAsync(milliseconds));
  } finally {
    vi.useRealTimers();
  }
}
