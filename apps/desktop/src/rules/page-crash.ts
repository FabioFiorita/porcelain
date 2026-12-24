const CRASHES_BEFORE_ASKING = 3;
const CRASH_WINDOW_MS = 60_000;

export function recordPageCrash(
  earlier: readonly number[],
  now: number,
): { crashes: number[]; next: 'reload' | 'ask' } {
  const crashes = [...earlier, now].filter(
    (time) => now - time < CRASH_WINDOW_MS,
  );
  return {
    crashes,
    next: crashes.length < CRASHES_BEFORE_ASKING ? 'reload' : 'ask',
  };
}
