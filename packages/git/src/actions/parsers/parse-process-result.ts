import { stripVTControlCharacters } from 'node:util';
import type { GitProcessResult } from '../../shared/commands/run-git.ts';
import type { GitActionOutcome } from '../dtos/git-action.ts';

export function processFailure(
  result: GitProcessResult,
): GitActionOutcome | undefined {
  if (
    result.interrupted ||
    !result.descendantsStopped ||
    result.exitCode === null
  )
    return {
      state: 'indeterminate',
      reason: result.descendantsStopped
        ? 'OUTCOME_UNKNOWN'
        : 'PROCESS_GROUP_UNCONFIRMED',
      refreshRequired: result.started,
    };
  if (result.exitCode !== 0) {
    const message = gitMessage(result.stderr.toString('utf8'));
    return {
      state: 'rejected',
      reason: 'GIT_REJECTED',
      ...(message ? { message } : {}),
      refreshRequired: result.started,
    };
  }
  return undefined;
}

const PROGRESS =
  /^(?:remote: )?(?:[A-Z][a-z]+(?: [a-z]+)*:\s+(?:\d+%|\d+, done)|Delta compression using |Total \d+ \(delta )/u;

function gitMessage(stderr: string): string {
  return stripVTControlCharacters(stderr)
    .split('\n')
    .map((line) => line.trimEnd().split('\r').at(-1)?.trimEnd() ?? '')
    .filter((line) => !PROGRESS.test(line))
    .join('\n')
    .trim();
}
