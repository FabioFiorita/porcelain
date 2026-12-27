import { Effect } from 'effect';
import type { GitLimits } from '../../shared/dtos/git-limits.ts';
import { runInspection } from './run-inspection.ts';

export const readUpstreamOid = Effect.fn('Git.readUpstreamOid')(function* (
  checkout: string,
  upstream: string,
  limits: GitLimits,
) {
  const output = yield* runInspection(
    checkout,
    [
      'for-each-ref',
      '--count=1',
      '--format=%(objectname) %(refname)',
      upstream,
    ],
    limits,
    { maxBytes: limits.inspection.upstreamOidBytes },
  );
  const [oid, ref] = output.toString('utf8').trimEnd().split(' ');
  return oid && ref === upstream ? oid : null;
});
