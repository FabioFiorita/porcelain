import { Effect } from 'effect';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import type { ActionRemote } from '../dtos/git-action-snapshot.ts';
import { shortBranchName } from '../../shared/parsers/refs.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';

export const pushedFromHere = Effect.fn('Git.pushedFromHere')(function* (
  process: GitProcessRunner,
  branchRef: string,
  remote: ActionRemote,
  destinationRef: string,
): Effect.fn.Return<boolean, ActionFailure, ActionPlatform> {
  const reflog = yield* process.execute([
    'log',
    '--walk-reflogs',
    '--format=%gs',
    remote.trackingRef,
    '--',
  ]);
  if (reflog.stdout.toString('utf8').split('\n').includes('update by push'))
    return true;
  const key = `branch.${shortBranchName(branchRef)}`;
  const followed = yield* process.execute(['config', '--get', `${key}.remote`]);
  const merged = yield* process.execute(['config', '--get', `${key}.merge`]);
  return (
    followed.stdout.toString('utf8').trimEnd() === remote.name &&
    merged.stdout.toString('utf8').trimEnd() === destinationRef
  );
});
