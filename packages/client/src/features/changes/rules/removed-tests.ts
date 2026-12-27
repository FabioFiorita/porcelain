import { commonFolder } from './folder-areas.ts';
import type { PiledFile } from './review-piles.ts';

type RemovedTestFolder = {
  folder: string;
  files: readonly PiledFile[];
  tests: number;
};

type RemovedTests = {
  files: number;
  tests: number;
  kept: number;
  added: number;
  gone: readonly RemovedTestFolder[];
  trimmed: readonly PiledFile[];
};

const removedNames = (files: readonly PiledFile[]) =>
  files.flatMap(({ edit }) => edit?.removedTests ?? []);

function byFolder(files: readonly PiledFile[]): RemovedTestFolder[] {
  const folders = new Map<string, PiledFile[]>();
  for (const file of files) {
    const folder = commonFolder([file.path]);
    folders.set(folder, [...(folders.get(folder) ?? []), file]);
  }
  return [...folders]
    .map(([folder, inside]) => ({
      folder,
      files: inside,
      tests: removedNames(inside).length,
    }))
    .sort((left, right) => right.tests - left.tests);
}

export function removedTests(
  files: readonly PiledFile[],
  gone: readonly PiledFile[],
): RemovedTests {
  const names = removedNames(files);
  return {
    files: gone.length,
    tests: names.length,
    kept: names.filter(({ nowIn }) => nowIn !== undefined).length,
    added: files.reduce((sum, { edit }) => sum + (edit?.addedTests ?? 0), 0),
    gone: byFolder(gone),
    trimmed: files
      .filter(
        ({ status, edit }) =>
          status !== 'deleted' && (edit?.removedTests.length ?? 0) > 0,
      )
      .sort(
        (left, right) =>
          (right.edit?.removedTests.length ?? 0) -
          (left.edit?.removedTests.length ?? 0),
      ),
  };
}
