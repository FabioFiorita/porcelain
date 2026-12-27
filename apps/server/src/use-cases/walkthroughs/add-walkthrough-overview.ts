import { Context, Effect, Layer } from 'effect';
import {
  ReadBranchChangesService,
  ReadBranchPatchesService,
} from '@porcelain/changes/services';
import type {
  AddOverviewRequest,
  AddOverviewResponse,
  WorktreePathQuery,
} from '@porcelain/contracts/walkthroughs';
import {
  OverviewStore,
  WalkthroughHeadReader,
} from '@porcelain/walkthroughs/ports';
import { claimPaths } from '@porcelain/walkthroughs/rules';
import { AddOverviewService } from '@porcelain/walkthroughs/services';
import { AnnounceWalkthroughUseCasePort } from '../../ports/announce-walkthrough-use-case-port.ts';
import { ClaimCheckQueue } from '../../ports/claim-check-queue.ts';
import type { WorktreeAccessFailure } from '../../ports/worktree-access-failure.ts';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';
import { makeWorktreeAtPath } from '../../runtime/worktree-at-path.ts';

type ReadPatches = ReturnType<
  Context.Service.Shape<typeof ReadBranchPatchesService>['execute']
>;

export class AddWalkthroughOverviewUseCase extends Context.Service<
  AddWalkthroughOverviewUseCase,
  {
    readonly execute: (
      input: WorktreePathQuery & AddOverviewRequest,
    ) => Effect.Effect<
      AddOverviewResponse,
      WorktreeAccessFailure | Effect.Error<ReadPatches>
    >;
  }
>()('@porcelain/server/AddWalkthroughOverviewUseCase') {
  static readonly layer = Layer.effect(
    AddWalkthroughOverviewUseCase,
    Effect.gen(function* () {
      const worktreeAtPath = yield* makeWorktreeAtPath;
      const access = yield* WorktreeAccess;
      const heads = yield* WalkthroughHeadReader;
      const patches = yield* ReadBranchPatchesService;
      const changes = yield* ReadBranchChangesService;
      const add = yield* AddOverviewService;
      const store = yield* OverviewStore;
      const checks = yield* ClaimCheckQueue;
      const events = yield* AnnounceWalkthroughUseCasePort;
      return {
        execute: Effect.fn('AddWalkthroughOverviewUseCase.execute')(function* ({
          path,
          html,
          claims,
          base,
        }) {
          const worktreeId = yield* worktreeAtPath(path);
          const at = { worktreeId, base };
          const read = yield* access.read(worktreeId, (worktree) =>
            Effect.gen(function* () {
              const { branch } = yield* heads.read(at);
              const { id, projectId, path: worktreePath } = worktree;
              const own = { worktreeId: id, projectId, worktreePath, branch };
              if (claims === undefined) {
                const { head } = yield* changes.execute(at);
                return {
                  ...own,
                  headOid: head.oid,
                  baseRef: undefined,
                  review: undefined,
                };
              }
              const change = yield* patches.execute(at);
              const { headOid, baseRef, mergeBaseOid } = change;
              const files = change.files.map(({ content, ...file }) => ({
                ...file,
                patch: content?.kind === 'text' ? content.patch : undefined,
              }));
              const named = claimPaths(claims);
              const text = (commitOid: string, paths: readonly string[]) =>
                heads.files({ worktreeId: id, worktreePath, commitOid, paths });
              const sources = {
                new: yield* text(headOid, named.new),
                old: yield* text(mergeBaseOid, named.old),
              };
              return {
                ...own,
                headOid,
                baseRef,
                review: { mergeBaseOid, claims, files, sources },
              };
            }),
          );
          const added = yield* access.write(worktreeId, () =>
            add.execute({ ...read, html }),
          );
          yield* events.execute({ worktreeId });
          const saved = yield* store.read(read);
          if (claims !== undefined && saved.claims)
            yield* checks.execute({ ...read, claimsId: saved.claims.id });
          return {
            ...added,
            files: read.review?.files.length ?? 0,
            baseRef: read.baseRef,
          };
        }),
      };
    }),
  );
}
