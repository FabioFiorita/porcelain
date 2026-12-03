import { Context, Effect, Layer } from 'effect';
import type {
  PullRequestWorktree,
  PullRequestWorktreeTarget,
} from '../models/pull-request-worktree.ts';
import { PullRequestWorktreeCreator } from '../ports/pull-request-worktree-creator.ts';
import { PullRequestWorktreeRefusedError } from '../errors/pull-request-worktree-refused-error.ts';
type Input = Omit<PullRequestWorktreeTarget, 'branch' | 'baseBranch'> & {
  number: number;
  pull:
    | {
        number: number;
        state: 'open' | 'merged' | 'closed';
        headBranch: string;
        baseBranch: string;
        crossRepository?: boolean | undefined;
      }
    | undefined;
};
export class OpenPullRequestWorktreeService extends Context.Service<
  OpenPullRequestWorktreeService,
  {
    readonly execute: (
      input: Input,
    ) => Effect.Effect<PullRequestWorktree, PullRequestWorktreeRefusedError>;
  }
>()('@porcelain/projects/OpenPullRequestWorktreeService') {
  static readonly layer = Layer.effect(
    OpenPullRequestWorktreeService,
    Effect.gen(function* () {
      const creator = yield* PullRequestWorktreeCreator;
      return {
        execute: Effect.fn('OpenPullRequestWorktreeService.execute')(
          function* (input) {
            const pull = input.pull;
            if (!pull || pull.number !== input.number)
              return yield* new PullRequestWorktreeRefusedError({
                message:
                  'The pull request could not be read from GitHub. Nothing was created. Try again.',
              });
            if (pull.state !== 'open')
              return yield* new PullRequestWorktreeRefusedError({
                message: `Pull request #${pull.number} is ${pull.state}. Only an open pull request can be opened as a worktree.`,
              });
            if (pull.crossRepository === true)
              return yield* new PullRequestWorktreeRefusedError({
                message:
                  'Pull requests from forks cannot be opened as a worktree yet.',
              });
            return yield* creator.execute({
              commonDirectory: input.commonDirectory,
              repositoryIdentity: input.repositoryIdentity,
              branch: pull.headBranch,
              baseBranch: pull.baseBranch,
            });
          },
        ),
      };
    }),
  );
}
