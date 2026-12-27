import { Context, Effect, Layer } from 'effect';
import type { WorktreeParams } from '@porcelain/contracts/shared';
import type { WalkthroughOverview } from '@porcelain/contracts/walkthroughs';
import type { GitIoFailure } from '@porcelain/git/errors';
import type { OverviewNotFoundError } from '@porcelain/walkthroughs/errors';
import { WalkthroughHeadReader } from '@porcelain/walkthroughs/ports';
import { BeginClaimCheckService } from '@porcelain/walkthroughs/services';
import { AnnounceWalkthroughUseCasePort } from '../../ports/announce-walkthrough-use-case-port.ts';
import { ClaimCheckQueue } from '../../ports/claim-check-queue.ts';
import type { WorktreeAccessFailure } from '../../ports/worktree-access-failure.ts';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';

export class CheckWalkthroughClaimsUseCase extends Context.Service<
  CheckWalkthroughClaimsUseCase,
  {
    readonly execute: (
      input: WorktreeParams,
    ) => Effect.Effect<
      WalkthroughOverview,
      WorktreeAccessFailure | GitIoFailure | OverviewNotFoundError
    >;
  }
>()('@porcelain/server/CheckWalkthroughClaimsUseCase') {
  static readonly layer = Layer.effect(
    CheckWalkthroughClaimsUseCase,
    Effect.gen(function* () {
      const access = yield* WorktreeAccess;
      const heads = yield* WalkthroughHeadReader;
      const begin = yield* BeginClaimCheckService;
      const checks = yield* ClaimCheckQueue;
      const events = yield* AnnounceWalkthroughUseCasePort;
      return {
        execute: Effect.fn('CheckWalkthroughClaimsUseCase.execute')(function* ({
          worktreeId,
        }) {
          const { at, overview, begun } = yield* access.write(
            worktreeId,
            (worktree) =>
              Effect.gen(function* () {
                const { branch } = yield* heads.read({ worktreeId });
                const at = {
                  worktreeId,
                  worktreePath: worktree.path,
                  projectId: worktree.projectId,
                  branch,
                };
                const { claimsId, ...check } = yield* begin.execute(at);
                return { at: { ...at, claimsId }, ...check };
              }),
          );
          if (begun) {
            yield* events.execute({ worktreeId });
            yield* checks.execute(at);
          }
          return overview;
        }),
      };
    }),
  );
}
