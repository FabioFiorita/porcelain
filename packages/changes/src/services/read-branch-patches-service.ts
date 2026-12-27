import { type GitIoFailure } from '@porcelain/git/errors';
import { Effect, Context, Layer } from 'effect';
import { type WorktreeRead } from '@porcelain/effects/worktree';
import { BranchBaseNotFoundError } from '../errors/branch-base-not-found-error.ts';
import { CommitNotFoundError } from '../errors/commit-not-found-error.ts';
import { type UnbornBranchError } from '../errors/unborn-branch-error.ts';
import { type UnrelatedBranchError } from '../errors/unrelated-branch-error.ts';
import {
  type ReadBranchPatchesInput,
  type ReadBranchPatchesResult,
} from '../models/branch-edits.ts';
import { type ChangeDiffContent } from '../models/change-diff.ts';
import { BranchRangeReader } from '../ports/branch-range-reader.ts';
import { ReadBranchChangesService } from './read-branch-changes-service.ts';

const FILES_PER_READ = 1000;

const filePaths = (file: {
  oldPath: string | undefined;
  newPath: string | undefined;
}) => [
  ...new Set([file.oldPath, file.newPath].filter((path) => path !== undefined)),
];

export class ReadBranchPatchesService extends Context.Service<
  ReadBranchPatchesService,
  {
    readonly execute: (
      input: ReadBranchPatchesInput,
    ) => Effect.Effect<
      ReadBranchPatchesResult,
      | GitIoFailure
      | BranchBaseNotFoundError
      | CommitNotFoundError
      | UnbornBranchError
      | UnrelatedBranchError,
      WorktreeRead
    >;
  }
>()('@porcelain/changes/ReadBranchPatchesService') {
  static readonly layer = Layer.effect(
    ReadBranchPatchesService,
    Effect.gen(function* () {
      const branchRangeReaderCapability = yield* BranchRangeReader;
      const readBranchChangesCapability = yield* ReadBranchChangesService;

      return {
        execute: Effect.fn('ReadBranchPatchesService.execute')(function* (
          input: ReadBranchPatchesInput,
        ) {
          const { head, base, mergeBaseOid, files } =
            yield* readBranchChangesCapability.execute(input);
          if (base === undefined || mergeBaseOid === undefined)
            return yield* Effect.fail(new BranchBaseNotFoundError());
          const patches = new Map<string, ChangeDiffContent>();
          for (let at = 0; at < files.length; at += FILES_PER_READ) {
            const read = yield* branchRangeReaderCapability.readBranchPatches({
              worktreeId: input.worktreeId,
              baseOid: mergeBaseOid,
              headOid: head.oid,
              paths: files.slice(at, at + FILES_PER_READ).map(filePaths),
            });
            if (read.kind === 'missing')
              return yield* Effect.fail(new CommitNotFoundError());
            for (const { paths, content } of read.patches)
              patches.set(paths.join('\0'), content);
          }
          return {
            headOid: head.oid,
            baseRef: base.ref,
            mergeBaseOid,
            files: files.map((file) => ({
              path: file.path,
              oldPath: file.oldPath,
              status: file.status,
              sameContent:
                file.oldOid !== undefined &&
                file.oldOid === file.newOid &&
                file.oldMode === file.newMode,
              content: patches.get(filePaths(file).join('\0')),
            })),
          };
        }),
      };
    }),
  );
}
