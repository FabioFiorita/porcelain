import { Effect, Layer } from 'effect';
import {
  captureGitPlatform,
  postGitHubIssueComment,
  rerunGitHubActions,
} from '@porcelain/git/discovery';
import { GitHubPullRequestActions } from '@porcelain/reviews/ports';
import { PullRequestActionRefusedError } from '@porcelain/reviews/errors';
import type { Limits } from '../../config/limits.ts';
import { refusedWrite } from './github-write-refusal.ts';
import { lacksAccess, type GitHubAccessMemo } from './github-access-memo.ts';

const refusedRerun = (error: {
  readonly _tag: string;
  readonly reason?: unknown;
}) => error._tag === 'GitHubWriteRefusedError' || lacksAccess(error);

export const ghPullRequestActionsLayer = (
  limits: Limits['git'],
  access: GitHubAccessMemo,
) =>
  Layer.effect(
    GitHubPullRequestActions,
    Effect.gen(function* () {
      const provide = yield* captureGitPlatform();
      return GitHubPullRequestActions.of({
        rerun: (input) =>
          rerunGitHubActions(input, limits).pipe(
            provide,
            access.forgetWhenRefused(input, refusedRerun),
            Effect.mapError(refusedWrite),
          ),
        comment: (input) =>
          postGitHubIssueComment(input, limits).pipe(
            provide,
            access.forgetWhenRefused(input, lacksAccess),
            Effect.map((url) => ({ url })),
            Effect.mapError((error) => {
              if (error._tag === 'GitHubWriteUncertainError')
                return new PullRequestActionRefusedError({
                  reason: 'comment-delivery-uncertain',
                });
              return refusedWrite(error);
            }),
          ),
      });
    }),
  );
