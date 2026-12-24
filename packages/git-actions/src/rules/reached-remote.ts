import type { GitActionIntent } from '../models/git-action-intent.ts';
import type { GitActionOutcome } from '../models/git-action-outcome.ts';

export function reachedRemote(
  action: GitActionIntent['action'],
  outcome: GitActionOutcome,
): boolean {
  return (
    (action === 'fetch' || action === 'pull' || action === 'push') &&
    (outcome.state === 'succeeded' || outcome.state === 'no-change')
  );
}
