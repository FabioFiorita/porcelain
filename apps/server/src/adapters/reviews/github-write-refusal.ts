import { PullRequestActionRefusedError } from '@porcelain/reviews/errors';

export const refusedWrite = (
  error:
    | { readonly _tag: 'GitHubWriteRefusedError'; readonly detail: string }
    | {
        readonly _tag: 'GitHubCommandError';
        readonly reason: PullRequestActionRefusedError['reason'] | 'not-found';
      },
) =>
  error._tag === 'GitHubWriteRefusedError'
    ? new PullRequestActionRefusedError({
        reason: 'refused',
        detail: error.detail || undefined,
      })
    : new PullRequestActionRefusedError({
        reason:
          error.reason === 'not-found'
            ? 'pull-request-not-found'
            : error.reason,
      });
