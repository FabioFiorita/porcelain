import { FILE_QUICK_OPEN_MAX } from '../../../config/limits.ts';
import { relativePathSchema } from '@porcelain/contracts/shared';
import * as Schema from 'effect/Schema';

export function quickOpenPath(query: string): string | null {
  const path = withoutLineNumber(query);
  if (!path.includes('/') && !path.startsWith('.')) return null;
  const decoded = Schema.decodeUnknownOption(relativePathSchema)(path);
  return decoded._tag === 'Some' ? decoded.value : null;
}

export function quickOpenLine(query: string): number | undefined {
  const line = Number(/:(\d+)(?::\d+)?$/.exec(query.trim())?.[1]);
  return Number.isSafeInteger(line) && line > 0 ? line : undefined;
}

const withoutLineNumber = (query: string) =>
  query.trim().replace(/(?::\d+){1,2}$/, '');

export function quickOpenMatches(paths: readonly string[], query: string) {
  return fileSearchMatches(paths, query).slice(0, FILE_QUICK_OPEN_MAX);
}

export function fileSearchMatches(paths: readonly string[], query: string) {
  const needle = withoutLineNumber(query).toLowerCase();
  const words = needle.split(/\s+/);
  const matches = (text: string) => words.every((word) => text.includes(word));
  return paths
    .filter((path) => matches(path.toLowerCase()))
    .map((path) => {
      const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
      const rank =
        name === needle
          ? 0
          : name.startsWith(needle)
            ? 1
            : matches(name)
              ? 2
              : 3;
      return { path, rank };
    })
    .sort(
      (left, right) =>
        left.rank - right.rank ||
        left.path.length - right.path.length ||
        (left.path < right.path ? -1 : left.path > right.path ? 1 : 0),
    )
    .map(({ path }) => path);
}
