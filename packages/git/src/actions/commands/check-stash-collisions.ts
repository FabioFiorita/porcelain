import { Effect } from 'effect';
import { join } from 'node:path';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import { GitActionRejectedError } from '../../shared/errors/git-action-rejected-error.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';
import { processFailure } from '../parsers/parse-process-result.ts';
import { readActionCommand } from './read-action-command.ts';
import { readActionFile } from './read-action-file.ts';
import { readOptionalActionOid } from './read-optional-action-oid.ts';

const NOTHING_IGNORED = 1;

const splitNames = (output: string) => output.split('\0').filter(Boolean);

export const checkStashCollisions = Effect.fn('Git.checkStashCollisions')(
  function* (
    process: GitProcessRunner,
    stashOid: string,
  ): Effect.fn.Return<void, ActionFailure, ActionPlatform> {
    const changed = splitNames(
      yield* readActionCommand(process, [
        'diff-tree',
        '-r',
        '--name-only',
        '--no-renames',
        '-z',
        `${stashOid}^1`,
        stashOid,
      ]),
    );
    const untrackedOid = yield* readOptionalActionOid(process, `${stashOid}^3`);
    const untracked = untrackedOid
      ? splitNames(
          yield* readActionCommand(process, [
            'ls-tree',
            '-r',
            '--name-only',
            '-z',
            untrackedOid,
          ]),
        )
      : [];
    const paths = [...new Set([...changed, ...untracked])];
    if (!paths.length) return;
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
    if (
      (yield* anyIgnored(process, files)) ||
      (yield* anyIgnoredInside(process, folders))
    )
      return yield* new GitActionRejectedError({ reason: 'CHECKOUT_BUSY' });
  },
);

const anyIgnored = Effect.fn('Git.anyIgnored')(function* (
  process: GitProcessRunner,
  files: ReadonlySet<string>,
): Effect.fn.Return<boolean, ActionFailure, ActionPlatform> {
  if (!files.size) return false;
  const ignored = yield* process.execute(
    ['check-ignore', '-z', '--stdin'],
    `${[...files].join('\0')}\0`,
  );
  if (!ignored.interrupted && ignored.exitCode === NOTHING_IGNORED)
    return false;
  const failure = processFailure(ignored);
  if (failure)
    return yield* new GitActionRejectedError({
      reason: failure.reason ?? 'GIT_REJECTED',
    });
  return true;
});

const anyIgnoredInside = Effect.fn('Git.anyIgnoredInside')(function* (
  process: GitProcessRunner,
  folders: ReadonlySet<string>,
): Effect.fn.Return<boolean, ActionFailure, ActionPlatform> {
  if (!folders.size) return false;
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
  return ignored !== '';
});
