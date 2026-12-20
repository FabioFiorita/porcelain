import { Context, Effect, Layer } from 'effect';
import type {
  BranchArchiveTarget,
  ArchivePullRequestResponse,
} from '../models/archive-branch.ts';
import { BranchArchiver } from '../ports/branch-archiver.ts';
import { BranchArchiveRefusedError } from '../errors/branch-archive-refused-error.ts';
type Input = Omit<
  BranchArchiveTarget,
  'branch' | 'mergedHead' | 'worktreePath' | 'pullRequestHead'
> & {
  number: number;
  pull:
    | {
        number: number;
        state: 'open' | 'merged' | 'closed';
        headBranch: string;
        headSha: string;
        headRepository?: string | undefined;
      }
    | undefined;
  worktrees: readonly { branch: string | undefined; path: string }[];
};
export class ArchiveBranchService extends Context.Service<
  ArchiveBranchService,
  {
    readonly execute: (
      input: Input,
    ) => Effect.Effect<ArchivePullRequestResponse, BranchArchiveRefusedError>;
  }
>()('@porcelain/projects/ArchiveBranchService') {
  static readonly layer = Layer.effect(
    ArchiveBranchService,
    Effect.gen(function* () {
      const archiver = yield* BranchArchiver;
      return {
        execute: Effect.fn('ArchiveBranchService.execute')(function* (input) {
          const pull = input.pull;
          if (!pull || pull.number !== input.number)
            return yield* new BranchArchiveRefusedError({
              message:
                'The pull request or repository could not be confirmed. Nothing was deleted. Reopen the pull request and preview the archive again.',
            });
          if (pull.state === 'open')
            return yield* new BranchArchiveRefusedError({
              message:
                'Only a merged or closed pull request can be archived. Refresh the pull request and retry.',
            });
          const worktree = input.worktrees.find(
            (tree) => tree.branch === `refs/heads/${pull.headBranch}`,
          );
          const plan = yield* archiver.execute({
            ...input,
            branch: pull.headBranch,
            pullRequestHead: {
              repository: pull.headRepository,
              oid: pull.headSha,
            },
            worktreePath: worktree?.path,
            mergedHead: pull.state === 'merged' ? pull.headSha : undefined,
          });
          return { archived: input.confirmation !== undefined, plan };
        }),
      };
    }),
  );
}
