const LOOK_AGAIN_MS = 15 * 60_000;

export function shouldLookForUpdate(lastLook: number | undefined, now: number) {
  return lastLook === undefined || now - lastLook >= LOOK_AGAIN_MS;
}
