import { readActionFile } from './read-action-file.ts';
import { Effect } from 'effect';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import { readGitPaths } from './read-git-paths.ts';
import { GitActionRejectedError } from '../../shared/errors/git-action-rejected-error.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';

const MARKERS = [
  'MERGE_HEAD',
  'CHERRY_PICK_HEAD',
  'REVERT_HEAD',
  'rebase-merge',
  'rebase-apply',
  'sequencer',
  'index.lock',
];

export const rejectBusyCheckout = Effect.fn('Git.rejectBusyCheckout')(
  function* (
    process: GitProcessRunner,
    allowMerge = false,
    ignoreIndexLock = false,
  ): Effect.fn.Return<'merge' | null, ActionFailure, ActionPlatform> {
    let merge = false;
    const paths = yield* readGitPaths(process, MARKERS);
    for (const [index, path] of paths.entries()) {
      const name = MARKERS[index];
      if ((yield* readActionFile(path)) === null) continue;
      if (name === 'MERGE_HEAD' && allowMerge) {
        merge = true;
        continue;
      }
      if (name === 'index.lock' && ignoreIndexLock) continue;
      return yield* new GitActionRejectedError({ reason: 'CHECKOUT_BUSY' });
    }
    return merge ? 'merge' : null;
  },
);
