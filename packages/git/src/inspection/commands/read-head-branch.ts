import { Effect } from 'effect';
import type { GitLimits } from '../../shared/dtos/git-limits.ts';
import {
  HEAD_BRANCH_ARGS,
  shortBranchName,
} from '../../shared/parsers/refs.ts';
import type { EffectCheckoutSession } from '../interfaces/git-session.ts';
import { runInspection } from './run-inspection.ts';

const DETACHED = 1;

export const readHeadBranch = Effect.fn('Git.readHeadBranch')(function* (
  session: EffectCheckoutSession,
  limits: GitLimits,
) {
  yield* session.verify();
  const ref = yield* runInspection(session.path, HEAD_BRANCH_ARGS, limits).pipe(
    Effect.map((output) => output.toString('utf8').trim()),
    Effect.catchTag('GitCommandError', (error) =>
      error.exitCode === DETACHED ? Effect.succeed('') : Effect.fail(error),
    ),
  );
  return ref === '' ? undefined : shortBranchName(ref);
});
