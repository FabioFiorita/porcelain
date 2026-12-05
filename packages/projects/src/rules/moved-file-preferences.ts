import type { FilePreference } from '../models/file-preference.ts';

export function movedFilePreferences(
  preferences: readonly FilePreference[],
  path: string,
  destination: string | undefined,
): { remove: string[]; save: FilePreference[] } {
  const moved = preferences.filter(
    (preference) =>
      preference.path === path || preference.path.startsWith(`${path}/`),
  );
  return {
    remove: moved.map((preference) => preference.path),
    save:
      destination === undefined
        ? []
        : moved.map((preference) => ({
            ...preference,
            path: `${destination}${preference.path.slice(path.length)}`,
          })),
  };
}
