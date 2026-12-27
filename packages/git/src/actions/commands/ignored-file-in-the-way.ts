import { Effect } from 'effect';
import { join } from 'node:path';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import { GitActionRejectedError } from '../../shared/errors/git-action-rejected-error.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';
import { processFailure } from '../parsers/parse-process-result.ts';
import { readActionCommand } from './read-action-command.ts';
import { readActionFile } from './read-action-file.ts';

const NOTHING_IGNORED = 1;

export const ignoredFileInTheWay = Effect.fn('Git.ignoredFileInTheWay')(
  function* (
    process: GitProcessRunner,
    paths: readonly string[],
  ): Effect.fn.Return<string | undefined, ActionFailure, ActionPlatform> {
    if (!paths.length) return undefined;
    const root = (yield* readActionCommand(process, [
      'rev-parse',
      '--show-toplevel',
    ])).replace(/\n$/u, '');
    const files = new Set<string>();
    const folders = new Set<string>();
    const found = new Map<string, 'missing' | 'folder' | 'file'>();
    for (const path of paths) {
      const parts = path.split('/');
      for (let depth = 1; depth <= parts.length; depth += 1) {
        const place = parts.slice(0, depth).join('/');
        let kind = found.get(place);
        if (kind === undefined) {
          const info = yield* readActionFile(join(root, place));
          kind =
            info === null ? 'missing' : info.isDirectory() ? 'folder' : 'file';
          found.set(place, kind);
        }
        if (kind === 'missing') break;
        if (kind === 'file') {
          files.add(place);
          break;
        }
        if (depth === parts.length) folders.add(place);
      }
    }
    return (
      (yield* firstIgnored(process, files)) ??
      (yield* firstIgnoredInside(process, folders))
    );
  },
);

const firstIgnored = Effect.fn('Git.firstIgnored')(function* (
  process: GitProcessRunner,
  files: ReadonlySet<string>,
): Effect.fn.Return<string | undefined, ActionFailure, ActionPlatform> {
  if (!files.size) return undefined;
  const ignored = yield* process.execute(
    ['check-ignore', '-z', '--stdin'],
    `${[...files].join('\0')}\0`,
  );
  if (!ignored.interrupted && ignored.exitCode === NOTHING_IGNORED)
    return undefined;
  const failure = processFailure(ignored);
  if (failure)
    return yield* new GitActionRejectedError({
      reason: failure.reason ?? 'GIT_REJECTED',
    });
  return ignored.stdout.toString('utf8').split('\0')[0];
});

const firstIgnoredInside = Effect.fn('Git.firstIgnoredInside')(function* (
  process: GitProcessRunner,
  folders: ReadonlySet<string>,
): Effect.fn.Return<string | undefined, ActionFailure, ActionPlatform> {
  if (!folders.size) return undefined;
  const ignored = yield* readActionCommand(process, [
    '--literal-pathspecs',
    'ls-files',
    '--others',
    '--ignored',
    '--exclude-standard',
    '--directory',
    '-z',
    '--',
    ...folders,
  ]);
  return ignored.split('\0')[0] || undefined;
});
