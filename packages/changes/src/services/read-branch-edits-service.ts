import { type GitIoFailure } from '@porcelain/git/errors';
import { Effect, Context, Layer } from 'effect';
import { type WorktreeRead } from '@porcelain/effects/worktree';
import { type BranchBaseNotFoundError } from '../errors/branch-base-not-found-error.ts';
import { CommitNotFoundError } from '../errors/commit-not-found-error.ts';
import { type UnbornBranchError } from '../errors/unborn-branch-error.ts';
import { type UnrelatedBranchError } from '../errors/unrelated-branch-error.ts';
import {
  type ReadBranchEditsInput,
  type ReadBranchEditsResult,
} from '../models/branch-edits.ts';
import { type ChangeDiffContent } from '../models/change-diff.ts';
import { BranchRangeReader } from '../ports/branch-range-reader.ts';
import { describeEdits } from '../rules/describe-edits.ts';
import { ReadBranchChangesService } from './read-branch-changes-service.ts';

const FILES_PER_READ = 1000;

const filePaths = (file: {
  oldPath: string | undefined;
  newPath: string | undefined;
}) => [
  ...new Set([file.oldPath, file.newPath].filter((path) => path !== undefined)),
];

export class ReadBranchEditsService extends Context.Service<
  ReadBranchEditsService,
  {
    readonly execute: (
      input: ReadBranchEditsInput,
    ) => Effect.Effect<
      ReadBranchEditsResult,
      | GitIoFailure
      | BranchBaseNotFoundError
      | CommitNotFoundError
      | UnbornBranchError
      | UnrelatedBranchError,
      WorktreeRead
    >;
  }
>()('@porcelain/changes/ReadBranchEditsService') {
  static readonly layer = Layer.effect(
    ReadBranchEditsService,
    Effect.gen(function* () {
      const branchRangeReaderCapability = yield* BranchRangeReader;
      const readBranchChangesCapability = yield* ReadBranchChangesService;

      return {
        execute: Effect.fn('ReadBranchEditsService.execute')(function* (
          input: ReadBranchEditsInput,
        ) {
          const { head, mergeBaseOid, files } =
            yield* readBranchChangesCapability.execute(input);
          if (mergeBaseOid === undefined)
            return { headOid: head.oid, mergeBaseOid, files: [] };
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
            mergeBaseOid,
            files: describeEdits(
              files.map((file) => ({
                path: file.path,
                status: file.status,
                sameContent:
                  file.oldOid !== undefined && file.oldOid === file.newOid,
                content: patches.get(filePaths(file).join('\0')),
              })),
            ),
          };
        }),
      };
    }),
  );
}
