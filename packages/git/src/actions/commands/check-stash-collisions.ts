import { Effect } from 'effect';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import { GitActionRejectedError } from '../../shared/errors/git-action-rejected-error.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';
import { ignoredFileInTheWay } from './ignored-file-in-the-way.ts';
import { readActionCommand } from './read-action-command.ts';
import { readOptionalActionOid } from './read-optional-action-oid.ts';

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
    if ((yield* ignoredFileInTheWay(process, paths)) !== undefined)
      return yield* new GitActionRejectedError({ reason: 'CHECKOUT_BUSY' });
  },
);
