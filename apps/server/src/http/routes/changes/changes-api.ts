import { requestBody } from '../../hooks/request-body.ts';
import { handlerAudit } from '../../diagnostics.ts';
import {
  ChangesApi,
  type ChangesPayload,
  type ReadChangesResponse,
} from '@porcelain/contracts/changes';
import { Effect, Layer } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { ListBranchBasesUseCase } from '../../../use-cases/changes/list-branch-bases.ts';
import { ListCommitsUseCase } from '../../../use-cases/changes/list-commits.ts';
import { ListFileCommitsUseCase } from '../../../use-cases/changes/list-file-commits.ts';
import { OrganizeBranchDiffUseCase } from '../../../use-cases/changes/organize-branch-diff.ts';
import { ReadBranchChangesUseCase } from '../../../use-cases/changes/read-branch-changes.ts';
import { ReadBranchDiffsUseCase } from '../../../use-cases/changes/read-branch-diffs.ts';
import { ReadChangeCountsUseCase } from '../../../use-cases/changes/read-change-counts.ts';
import { ReadChangeDiffsUseCase } from '../../../use-cases/changes/read-change-diffs.ts';
import { ReadChangesUseCase } from '../../../use-cases/changes/read-changes.ts';
import { ReadCommitDiffsUseCase } from '../../../use-cases/changes/read-commit-diffs.ts';
import { ReadCommitFilesUseCase } from '../../../use-cases/changes/read-commit-files.ts';
import { ReadGitStatusUseCase } from '../../../use-cases/changes/read-git-status.ts';

function compactChanges(answer: ReadChangesResponse): ChangesPayload {
  return {
    ...answer,
    changes: answer.changes.map(({ path, fingerprint, comparisons }) => ({
      path,
      fingerprint,
      comparisons: comparisons.map((change) => {
        if (change.scope === 'untracked' || change.scope === 'unmerged')
          return change;
        return {
          scope: change.scope,
          kind: change.kind,
          ...(change.oldPath !== path && { oldPath: change.oldPath }),
          ...(change.newPath !== path && { newPath: change.newPath }),
          ...(change.oldMode !== '100644' && { oldMode: change.oldMode }),
          ...(change.newMode !== '100644' && { newMode: change.newMode }),
          ...(!change.supported && { supported: false }),
        };
      }),
    })),
  };
}

const handlers = HttpApiBuilder.group(
  ChangesApi,
  'changes',
  Effect.fnUntraced(function* (handlers) {
    const listBranchBases = yield* ListBranchBasesUseCase;
    const listCommits = yield* ListCommitsUseCase;
    const listFileCommits = yield* ListFileCommitsUseCase;
    const organizeBranchDiff = yield* OrganizeBranchDiffUseCase;
    const readBranchChanges = yield* ReadBranchChangesUseCase;
    const readBranchDiffs = yield* ReadBranchDiffsUseCase;
    const readChangeCounts = yield* ReadChangeCountsUseCase;
    const readChangeDiffs = yield* ReadChangeDiffsUseCase;
    const readChanges = yield* ReadChangesUseCase;
    const readCommitDiffs = yield* ReadCommitDiffsUseCase;
    const readCommitFiles = yield* ReadCommitFilesUseCase;
    const readGitStatus = yield* ReadGitStatusUseCase;
    return handlers
      .handle('listBranchBases', ({ params }) =>
        listBranchBases.execute(params),
      )
      .handle('listCommits', ({ params, query }) =>
        listCommits.execute({ ...params, ...query }),
      )
      .handle('listFileCommits', ({ params, query }) =>
        listFileCommits.execute({ ...params, ...query }),
      )
      .handle('organizeBranchDiff', ({ params, payload }) =>
        organizeBranchDiff.execute({ ...params, ...payload }),
      )
      .handle('readBranchChanges', ({ params, query }) =>
        readBranchChanges.execute({ ...params, ...query }),
      )
      .handle('readBranchDiffs', ({ params, payload }) =>
        readBranchDiffs.execute({ ...params, ...payload }),
      )
      .handle('readChangeCounts', ({ query }) =>
        readChangeCounts.execute(query),
      )
      .handle('readChangeDiffs', ({ params, payload }) =>
        readChangeDiffs.execute({ ...params, ...payload }),
      )
      .handle('readChanges', ({ params }) =>
        readChanges.execute(params).pipe(Effect.map(compactChanges)),
      )
      .handle('readCommitDiffs', ({ params, payload }) =>
        readCommitDiffs.execute({ ...params, ...payload }),
      )
      .handle('readCommitFiles', ({ params, query }) =>
        readCommitFiles.execute({ ...params, ...query }),
      )
      .handle('readGitStatus', ({ params }) => readGitStatus.execute(params));
  }),
);

export const changesRoutes = HttpApiBuilder.layer(ChangesApi).pipe(
  Layer.provide(handlers),
  Layer.provide(handlerAudit.layer),
  Layer.provide(requestBody.layer),
);
