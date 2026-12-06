import { RepositoryUnavailableError } from '@porcelain/kernel/errors';
import { Effect, Layer } from 'effect';
import { readMergeBase, readWorkingTree } from '@porcelain/git/inspection';
import { captureGitPlatform } from '@porcelain/git/discovery';
import type { Limits } from '../../config/limits.ts';
import { readGitEffect } from '../../runtime/git-io.ts';
import { ChangeStatusReader } from '@porcelain/changes/ports';
import { WalkthroughHeadReader } from '@porcelain/walkthroughs/ports';
export const gitWalkthroughHeadReaderLayer = (limits: Limits['git']) =>
  Layer.effect(
    WalkthroughHeadReader,
    Effect.gen(function* () {
      const status = yield* ChangeStatusReader;
      const provideGit = yield* captureGitPlatform();
      return WalkthroughHeadReader.of({
        content: Effect.fn('WalkthroughHeadReader.content')(function* (input) {
          const [baseOid, snapshot] = yield* readGitEffect(
            input.worktreeId,
            Effect.all(
              [
                readMergeBase(input.worktreePath, input.baseRef, limits),
                readWorkingTree(input.worktreePath, undefined, limits),
              ],
              { concurrency: 'unbounded' },
            ).pipe(
              provideGit,
              Effect.mapError(() => new RepositoryUnavailableError()),
            ),
          );
          return baseOid === undefined
            ? undefined
            : { baseOid, contentTreeOid: snapshot.treeOid };
        }),
        read: Effect.fn('WalkthroughHeadReader.read')(function* (input) {
          return { branch: yield* status.readBranchName(input) };
        }),
      });
    }),
  );
