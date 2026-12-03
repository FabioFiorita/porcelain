import { Effect, Layer } from 'effect';
import { captureGitPlatform } from '@porcelain/git/discovery';
import { addPullRequestWorktree } from '@porcelain/git/actions';
import { PullRequestWorktreeCreator } from '@porcelain/projects/ports';
import { PullRequestWorktreeRefusedError } from '@porcelain/projects/errors';
import type { Limits } from '../../config/limits.ts';

export const gitPullRequestWorktreeCreatorLayer = (limits: Limits['git']) =>
  Layer.effect(
    PullRequestWorktreeCreator,
    Effect.gen(function* () {
      const provideGit = yield* captureGitPlatform();
      return {
        execute: Effect.fn('PullRequestWorktreeCreator.execute')(
          function* (input) {
            return yield* addPullRequestWorktree(input, limits).pipe(
              provideGit,
              Effect.mapError(
                (error) =>
                  new PullRequestWorktreeRefusedError({
                    message:
                      error._tag === 'GitWorktreeAddRefusedError'
                        ? error.message
                        : 'The repository could not be read. Nothing was created. Check repository access and try again.',
                  }),
              ),
            );
          },
        ),
      };
    }),
  );
