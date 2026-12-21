import { Context, Effect, Layer } from 'effect';
import { OpenTargetNotFoundError } from '../errors/open-target-not-found-error.ts';
import { pullRequestLink } from '../rules/pull-request-link.ts';
import { FindWorktreeForPathService } from './find-worktree-for-path-service.ts';

type OpenProject = {
  readonly id: string;
  readonly available: boolean;
  readonly repositoryKey?: string | undefined;
  readonly worktrees: readonly {
    readonly id: string;
    readonly path: string;
    readonly main: boolean;
    readonly available: boolean;
  }[];
};
type ResolveOpenTargetInput = {
  readonly projects: readonly OpenProject[];
  readonly path?: string | undefined;
  readonly pullRequest?: string | undefined;
};
type OpenTarget = {
  readonly projectId: string;
  readonly worktreeId: string;
  readonly pullRequest?: number;
};
type Problem =
  | { readonly kind: 'no-project'; readonly path: string }
  | { readonly kind: 'no-clone'; readonly repositoryKey: string }
  | { readonly kind: 'not-a-pull-request' }
  | { readonly kind: 'one-target' };

function failure(problem: Problem) {
  switch (problem.kind) {
    case 'no-project':
      return new OpenTargetNotFoundError({
        message: `No Porcelain project contains ${problem.path}. Add the repository in Porcelain with Open Project, then try again.`,
      });
    case 'no-clone':
      return new OpenTargetNotFoundError({
        message: `No Porcelain project is a clone of ${problem.repositoryKey}. Add a clone in Porcelain with Open Project, then try again.`,
      });
    case 'not-a-pull-request':
      return new OpenTargetNotFoundError({
        message: 'That is not a GitHub pull request link.',
      });
    case 'one-target':
      return new OpenTargetNotFoundError({
        message: 'Give Porcelain either a folder or a pull request link.',
      });
  }
}

export class ResolveOpenTargetService extends Context.Service<
  ResolveOpenTargetService,
  {
    readonly execute: (
      input: ResolveOpenTargetInput,
    ) => Effect.Effect<OpenTarget, OpenTargetNotFoundError>;
  }
>()('@porcelain/projects/ResolveOpenTargetService') {
  static readonly layer = Layer.effect(
    ResolveOpenTargetService,
    Effect.gen(function* () {
      const find = yield* FindWorktreeForPathService;
      return {
        execute: Effect.fn('ResolveOpenTargetService.execute')(function* ({
          projects,
          path,
          pullRequest,
        }: ResolveOpenTargetInput) {
          if ((path === undefined) === (pullRequest === undefined))
            return yield* failure({ kind: 'one-target' });
          if (path !== undefined) {
            const available = projects.filter((project) => project.available);
            const worktreeId = yield* find
              .execute({
                worktrees: available.flatMap((project) => project.worktrees),
                path,
              })
              .pipe(
                Effect.mapError(() => failure({ kind: 'no-project', path })),
              );
            const project = available.find((candidate) =>
              candidate.worktrees.some(
                (worktree) => worktree.id === worktreeId,
              ),
            );
            if (project === undefined)
              return yield* failure({ kind: 'no-project', path });
            return { projectId: project.id, worktreeId };
          }
          const pull = pullRequestLink(pullRequest ?? '');
          if (pull === undefined)
            return yield* failure({ kind: 'not-a-pull-request' });
          for (const project of projects) {
            if (
              !project.available ||
              project.repositoryKey !== pull.repositoryKey
            )
              continue;
            const available = project.worktrees.filter(
              (worktree) => worktree.available,
            );
            const worktree =
              available.find((candidate) => candidate.main) ?? available[0];
            if (worktree !== undefined)
              return {
                projectId: project.id,
                worktreeId: worktree.id,
                pullRequest: pull.number,
              };
          }
          return yield* failure({
            kind: 'no-clone',
            repositoryKey: pull.repositoryKey,
          });
        }),
      };
    }),
  );
}
