const TURNED_OFF = new Set(['false', 'no', 'off', '0']);

export function isTurnedOff(setting: string | undefined): boolean {
  return setting !== undefined && TURNED_OFF.has(setting.toLowerCase());
}
