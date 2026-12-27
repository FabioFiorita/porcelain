import { RepositoryUnavailableError } from '@porcelain/kernel/errors';
import { Clock, Effect, FileSystem, Layer, RcMap } from 'effect';
import {
  readFilesAtCommit,
  readMergeBase,
  readWorkingTree,
} from '@porcelain/git/inspection';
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
      const fs = yield* FileSystem.FileSystem;
      const objects = yield* RcMap.make({
        lookup: (_key: string) =>
          fs.makeTempDirectoryScoped({
            prefix: 'porcelain-walkthrough-objects-',
          }),
        idleTimeToLive: '10 seconds',
      });
      return WalkthroughHeadReader.of({
        content: Effect.fn('WalkthroughHeadReader.content')(function* (input) {
          const [baseOid, snapshot] = yield* readGitEffect(
            input.worktreeId,
            Effect.all(
              [
                readMergeBase(input.worktreePath, input.baseRef, limits),
                Effect.scoped(
                  Effect.gen(function* () {
                    const minute = Math.floor(
                      (yield* Clock.currentTimeMillis) / 60_000,
                    );
                    const directory = yield* RcMap.get(
                      objects,
                      `${input.worktreeId}:${minute}`,
                    );
                    return yield* readWorkingTree(
                      input.worktreePath,
                      undefined,
                      limits,
                      directory,
                    );
                  }),
                ),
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
        files: Effect.fn('WalkthroughHeadReader.files')((input) =>
          readGitEffect(
            input.worktreeId,
            readFilesAtCommit(
              input.worktreePath,
              input.commitOid,
              input.paths,
              limits,
            ).pipe(
              provideGit,
              Effect.mapError(() => new RepositoryUnavailableError()),
            ),
          ),
        ),
        read: Effect.fn('WalkthroughHeadReader.read')(function* (input) {
          return { branch: yield* status.readBranchName(input) };
        }),
      });
    }),
  );
