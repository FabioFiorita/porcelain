import { Effect } from 'effect';
import type { GitLimits } from '../../shared/dtos/git-limits.ts';
import { runInspection } from './run-inspection.ts';

export const listNestedCheckouts = Effect.fn('Git.listNestedCheckouts')(
  function* (checkout: string, limits: GitLimits) {
    const output = yield* runInspection(
      checkout,
      ['ls-files', '-z', '--others', '--exclude-standard'],
      limits,
      { maxBytes: limits.inspection.statusBytes },
    );
    return output
      .toString('utf8')
      .split('\0')
      .filter((path) => path.endsWith('/'))
      .map((path) => path.slice(0, -1));
  },
);
