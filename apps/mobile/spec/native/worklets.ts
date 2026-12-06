export function scheduleOnRN<Args extends unknown[]>(
  callback: (...args: Args) => void,
  ...args: Args
) {
  callback(...args);
}
