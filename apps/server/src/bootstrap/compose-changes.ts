import {
  WalkthroughModelReader,
  WalkthroughStore,
} from '@porcelain/walkthroughs/ports';
import {
  ReadCommitProfileModelsService,
  ResolveWalkthroughWriterService,
} from '@porcelain/walkthroughs/services';
import { OrganizeBranchDiffUseCaseOptions } from '../ports/organize-branch-diff-use-case-options.ts';
import { type Stores } from './compose-stores.ts';
import { GitStatusReads } from '../ports/git-status-reads.ts';
import { ReadTextFileService } from '@porcelain/files/services';
import { ReadEnvironmentService } from '@porcelain/access/services';
import { LaneKeys } from '../runtime/lane-keys.ts';
import { Lanes } from '../runtime/lanes.ts';
import { WorktreeConsistencyProbe } from '../ports/worktree-consistency-probe.ts';
import {
  ChangeStatusReader,
  BranchRangeReader,
  DiffOrganizer,
  OrganizeBranchOptions,
} from '@porcelain/changes/ports';
import type { Context } from 'effect';
import { Effect, Layer } from 'effect';
import { changesRoutes } from '../http/routes/changes/changes-api.ts';
import { WorktreeAccess } from '../runtime/worktree-access.ts';
import {
  CaptureOrganizableDiffService,
  CheckCommitService,
  OrganizeDiffService,
  ReadBranchDiffsService,
  CheckDiffSelectionService,
  ConfirmDiffObservationService,
  ReadCommitDiffsService,
  ReadCommitFilesService,
  ReadBranchChangesService,
  ReadBranchPatchesService,
  ReadChangeFingerprintsService,
  ReadChangeDiffsService,
} from '@porcelain/changes/services';
import { gitCommitHistoryReaderLayer } from '../adapters/changes/git-commit-history-reader.ts';
import { ListBranchBasesUseCase } from '../use-cases/changes/list-branch-bases.ts';
import { OrganizeBranchDiffUseCase } from '../use-cases/changes/organize-branch-diff.ts';
import { ReadBranchChangesUseCase } from '../use-cases/changes/read-branch-changes.ts';
import { ReadBranchDiffsUseCase } from '../use-cases/changes/read-branch-diffs.ts';
import { ListCommitsUseCase } from '../use-cases/changes/list-commits.ts';
import { ListFileCommitsUseCase } from '../use-cases/changes/list-file-commits.ts';
import { ReadChangeCountsUseCase } from '../use-cases/changes/read-change-counts.ts';
import { ReadChangeDiffsUseCase } from '../use-cases/changes/read-change-diffs.ts';
import { ReadChangesUseCase } from '../use-cases/changes/read-changes.ts';
import { ReadCommitDiffsUseCase } from '../use-cases/changes/read-commit-diffs.ts';
import { ReadCommitFilesUseCase } from '../use-cases/changes/read-commit-files.ts';
import { ReadGitStatusUseCase } from '../use-cases/changes/read-git-status.ts';
import { makeSharedReads } from '../runtime/shared-reads.ts';
import { CheckWorktreeUseCasePort } from '../ports/check-worktree-use-case-port.ts';
import { type ComposeContext } from './compose-context.ts';
import { type Shared } from './compose-shared.ts';

type ChangesDependencies = {
  shared: Shared;
  checkWorktree: CheckWorktreeUseCasePort;
  stores: Stores;
  walkthroughModels: WalkthroughModelReader;
  diffOrganizer: DiffOrganizer;
};

export function composeChanges(
  context: ComposeContext,
  dependencies: ChangesDependencies,
) {
  const { lanes, laneKeys } = context;
  const { shared } = dependencies;
  const { checkWorktree } = dependencies;
  const { readEnvironment, readChangeFingerprints, readChangeDiffs } = shared;
  const { branchRangeReader } = shared;
  const { limits } = context.settings;
  const ports = Layer.mergeAll(
    ReadCommitProfileModelsService.layer.pipe(
      Layer.provide(ResolveWalkthroughWriterService.layer),
      Layer.provide(
        Layer.succeed(WalkthroughModelReader, dependencies.walkthroughModels),
      ),
      Layer.provide(
        Layer.succeed(WalkthroughStore, dependencies.stores.walkthroughs),
      ),
    ),
    Layer.succeed(DiffOrganizer, dependencies.diffOrganizer),
    Layer.succeed(OrganizeBranchOptions, limits.organizeDiff),
    Layer.succeed(OrganizeBranchDiffUseCaseOptions, {
      deadlineMs: limits.gitActions.processDeadlineMs,
    }),
    Layer.succeed(CheckWorktreeUseCasePort, checkWorktree),
    Layer.succeed(WorktreeConsistencyProbe, shared.confirmWorktree),
    Layer.succeed(Lanes, lanes),
    Layer.succeed(LaneKeys, laneKeys),
    Layer.succeed(ChangeStatusReader, shared.changeStatusReader),
    gitCommitHistoryReaderLayer(
      shared.worktreeAccess,
      shared.gitVersion,
      context.settings.limits.git,
    ),
    Layer.succeed(ReadBranchChangesService, shared.readBranchChanges),
    Layer.succeed(BranchRangeReader, branchRangeReader),
    Layer.succeed(ReadChangeFingerprintsService, readChangeFingerprints),
    Layer.succeed(ReadEnvironmentService, readEnvironment),
    Layer.succeed(ReadChangeDiffsService, readChangeDiffs),
    Layer.succeed(ReadTextFileService, shared.readTextFileService),
    Layer.effect(
      GitStatusReads,
      makeSharedReads<
        Effect.Success<
          ReturnType<
            Context.Service.Shape<typeof ReadGitStatusUseCase>['execute']
          >
        >,
        Effect.Error<
          ReturnType<
            Context.Service.Shape<typeof ReadGitStatusUseCase>['execute']
          >
        >
      >(),
    ),
  );
  const services = Layer.mergeAll(
    WorktreeAccess.layer,
    ReadCommitFilesService.layer,
    CheckCommitService.layer,
    ReadCommitDiffsService.layer,
    ReadBranchDiffsService.layer,
    CaptureOrganizableDiffService.layer,
    OrganizeDiffService.layer,
    CheckDiffSelectionService.layer,
    ConfirmDiffObservationService.layer,
  ).pipe(
    Layer.provideMerge(ReadBranchPatchesService.layer),
    Layer.provideMerge(ports),
  );
  const operations = Layer.mergeAll(
    OrganizeBranchDiffUseCase.layer,
    ReadBranchChangesUseCase.layer,
    ReadBranchDiffsUseCase.layer,
    ListBranchBasesUseCase.layer,
    ReadChangesUseCase.layer,
    ReadChangeCountsUseCase.layer,
    ReadChangeDiffsUseCase.layer,
    ReadGitStatusUseCase.layer,
    ListCommitsUseCase.layer,
    ListFileCommitsUseCase.layer,
    ReadCommitFilesUseCase.layer,
    ReadCommitDiffsUseCase.layer,
  ).pipe(Layer.provideMerge(services));
  return Effect.gen(function* () {
    const runtime = yield* Layer.build(operations);
    return {
      routes: changesRoutes.pipe(Layer.provide(Layer.succeedContext(runtime))),
    };
  });
}
