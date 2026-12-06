import { Effect } from 'effect';
import type { GitLimits } from '../../shared/dtos/git-limits.ts';
import { gitRead } from '../../shared/commands/run-git.ts';
import { isBranchRef } from '../../shared/parsers/refs.ts';

const UNRELATED = 1;

export const readMergeBase = Effect.fn('Git.readMergeBase')(function* (
  checkout: string,
  baseRef: string,
  limits: GitLimits,
) {
  if (!isBranchRef(baseRef)) return undefined;
  const output = yield* gitRead(
    checkout,
    ['merge-base', baseRef, 'HEAD'],
    limits,
  ).pipe(
    Effect.map((buffer) => buffer.toString('utf8').trim()),
    Effect.catchTag('GitCommandError', (error) =>
      error.exitCode === UNRELATED ? Effect.succeed('') : Effect.fail(error),
    ),
  );
  return output === '' ? undefined : output;
});
