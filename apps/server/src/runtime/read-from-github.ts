import { Effect } from 'effect';
import type { ProjectPullRequestParams } from '@porcelain/contracts/projects';
import type { GitHubReadError } from '@porcelain/reviews/errors';
import type {
  ProjectGitHubTarget,
  ReadProjectGitHubTargetUseCasePort,
} from '../ports/read-project-github-target-use-case-port.ts';

type GitHubPull = Extract<
  ProjectGitHubTarget,
  { kind: 'available' }
>['repository'] & { readonly account: string; readonly number: number };

export const readFromGitHub = Effect.fn('readFromGitHub')(function* <A, R>(
  targets: ReadProjectGitHubTargetUseCasePort,
  input: ProjectPullRequestParams,
  read: (pull: GitHubPull) => Effect.Effect<A, GitHubReadError, R>,
) {
  const target = yield* targets.execute(input);
  if (target.kind !== 'available') return target;
  return yield* read({
    ...target.repository,
    account: target.account,
    number: input.number,
  }).pipe(
    Effect.catch((error) =>
      Effect.succeed({ kind: 'unavailable' as const, reason: error.reason }),
    ),
  );
});
