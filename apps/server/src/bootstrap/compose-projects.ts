import {
  SaveWalkthroughSettingsService,
  ReadProjectWalkthroughsService,
} from '@porcelain/walkthroughs/services';
import {
  WalkthroughStore,
  WalkthroughModelReader,
  WalkthroughInventoryReader,
} from '@porcelain/walkthroughs/ports';
import { SaveWalkthroughSettingsUseCase } from '../use-cases/projects/save-walkthrough-settings.ts';
import { DeleteWorktreeService } from '@porcelain/git-actions/services';
import { gitWorktreeCleanerLayer } from '../adapters/projects/git-worktree-cleaner.ts';
import { DeleteWorktreeUseCase } from '../use-cases/projects/delete-worktree.ts';
import type { ProjectNotFoundError } from '@porcelain/projects/errors';
import {
  ReadEnvironmentService,
  ReadEnvironmentLabelService,
} from '@porcelain/access/services';
import { InventoryScan } from '../ports/inventory-scan.ts';
import { WorktreeDating } from '../ports/worktree-dating.ts';
import { EventPublisher } from '../ports/event-publisher.ts';
import { LaneKeys } from '../runtime/lane-keys.ts';
import { Lanes } from '../runtime/lanes.ts';
import { WorktreeConsistencyProbe } from '../ports/worktree-consistency-probe.ts';
import { CheckWorktreeUseCasePort } from '../ports/check-worktree-use-case-port.ts';
import { IdSource } from '@porcelain/kernel/ports';
import { Context, Effect, Layer, Clock } from 'effect';
import { projectsRoutes } from '../http/routes/projects/projects-api.ts';
import {
  ProjectFolderReader,
  WorktreeCatalogStore,
  InventoryStore,
  WorktreePresenceStore,
  FilePreferenceStore,
  BrowseProjectFoldersOptions,
  SetFilePreferenceOptions,
  CollectAbsentWorktreesOptions,
} from '@porcelain/projects/ports';
import {
  BrowseProjectFoldersService,
  CheckProjectService,
  CollectAbsentWorktreesService,
  FindProjectService,
  ForgetProjectRecordsService,
  InspectProjectRepositoryService,
  ListExpiredWorktreesService,
  ListFilePreferencesService,
  ListProjectWorktreesService,
  ReadRepositoryOriginService,
  RecordWorktreeCatalogService,
  ReadWorktreeActivityService,
  RecordWorktreeActivityService,
  RecordWorktreePresenceService,
  RegisterProjectService,
  RemoveProjectService,
  RenameProjectService,
  SetFilePreferenceService,
  UpdateProjectAvailabilityService,
  ListRegisteredProjectsService,
  ListKnownWorktreesService,
  CheckWorktreeService,
  CheckRefreshedWorktreeService,
} from '@porcelain/projects/services';
import { gitProjectRepositoryReaderLayer } from '../adapters/projects/git-project-repository-reader.ts';
import { gitWorktreeListingReaderLayer } from '../adapters/projects/git-worktree-listing-reader.ts';
import { gitWorktreeActivityReaderLayer } from '../adapters/projects/git-worktree-activity-reader.ts';
import { Logger } from '../ports/logger.ts';
import { makeCoalescedWork } from '../runtime/coalesced-work.ts';
import { WorktreeAccess } from '../runtime/worktree-access.ts';
import { BrowseProjectFoldersUseCase } from '../use-cases/projects/browse-project-folders.ts';
import { CheckWorktreeUseCase } from '../use-cases/projects/check-worktree.ts';
import { CollectAbsentWorktreesUseCase } from '../use-cases/projects/collect-absent-worktrees.ts';
import { ListFilePreferencesUseCase } from '../use-cases/projects/list-file-preferences.ts';
import { ReadInventoryUseCasePort } from '../ports/read-inventory-use-case-port.ts';
import { ReadInventoryUseCase } from '../use-cases/projects/read-inventory.ts';
import { ScanInventoryUseCase } from '../use-cases/projects/scan-inventory.ts';
import { DateWorktreesUseCase } from '../use-cases/projects/date-worktrees.ts';
import { RefreshInventoryUseCase } from '../use-cases/projects/refresh-inventory.ts';
import { RegisterProjectUseCase } from '../use-cases/projects/register-project.ts';
import { RemoveProjectUseCase } from '../use-cases/projects/remove-project.ts';
import { RenameProjectUseCase } from '../use-cases/projects/rename-project.ts';
import { SetFilePreferenceUseCase } from '../use-cases/projects/set-file-preference.ts';
import { type ComposeContext } from './compose-context.ts';
import { type Shared } from './compose-shared.ts';
import { type Stores } from './compose-stores.ts';

type ProjectsDependencies = {
  stores: Stores;
  shared: Shared;
  walkthroughModels: WalkthroughModelReader;
  worktreeId: (projectId: string, metadataIdentity: string) => string;
  projectFolderReader: ProjectFolderReader;
};

class InventoryScanCoordinator extends Context.Service<
  InventoryScanCoordinator,
  Effect.Success<ReturnType<typeof makeCoalescedWork<ProjectNotFoundError>>>
>()('@porcelain/server/InventoryScanCoordinator') {
  static readonly layer = Layer.effect(
    InventoryScanCoordinator,
    Effect.flatMap(ScanInventoryUseCase, makeCoalescedWork),
  );
}

class WorktreeDatingCoordinator extends Context.Service<
  WorktreeDatingCoordinator,
  Effect.Success<ReturnType<typeof makeCoalescedWork<ProjectNotFoundError>>>
>()('@porcelain/server/WorktreeDatingCoordinator') {
  static readonly layer = Layer.effect(
    WorktreeDatingCoordinator,
    Effect.flatMap(DateWorktreesUseCase, makeCoalescedWork),
  );
}

export function composeProjects(
  context: ComposeContext,
  dependencies: ProjectsDependencies,
) {
  const { lanes, laneKeys, events, clock, ids, settings, logger } = context;
  const limits = settings.limits.projects;
  const { stores, shared, projectFolderReader } = dependencies;
  const inventory = stores.inventory;
  const worktreePresence = stores.worktreePresence;
  const filePreference = stores.filePreferences;
  const { catalog } = shared;
  const { listRegisteredProjects, listKnownWorktrees } = shared;
  const ports = Layer.mergeAll(
    Layer.succeed(WalkthroughStore, stores.walkthroughs),
    Layer.succeed(WalkthroughModelReader, dependencies.walkthroughModels),
    Layer.succeed(WalkthroughInventoryReader, stores.walkthroughInventory),
    gitWorktreeCleanerLayer(settings.limits.git),
    gitWorktreeListingReaderLayer({
      git: settings.limits.git,
      launches: settings.limits.inventory.listingLaunches,
      timeout: settings.limits.inventory.listingTimeout,
      worktreeId: dependencies.worktreeId,
    }).pipe(Layer.provide(Layer.succeed(Logger, logger))),
    gitWorktreeActivityReaderLayer({
      git: settings.limits.git,
      reads: settings.limits.inventory.activityReads,
      timeout: settings.limits.inventory.listingTimeout,
      budget: settings.limits.inventory.activityBudget,
    }).pipe(Layer.provide(Layer.succeed(Clock.Clock, clock))),
    gitProjectRepositoryReaderLayer(settings.limits.git),
    Layer.succeed(WorktreeCatalogStore, catalog),
    Layer.succeed(InventoryStore, inventory),
    Layer.succeed(WorktreePresenceStore, worktreePresence),
    Layer.succeed(Clock.Clock, clock),
    Layer.succeed(ListRegisteredProjectsService, listRegisteredProjects),
    Layer.succeed(ListKnownWorktreesService, listKnownWorktrees),
    Layer.succeed(Lanes, lanes),
    Layer.succeed(LaneKeys, laneKeys),
    Layer.succeed(EventPublisher, events),
    Layer.succeed(CheckWorktreeService, shared.checkWorktreeService),
    Layer.succeed(CheckRefreshedWorktreeService, shared.checkRefreshedWorktree),
    Layer.succeed(WorktreeConsistencyProbe, shared.confirmWorktree),
    Layer.succeed(ReadEnvironmentService, shared.readEnvironment),
    Layer.succeed(ReadEnvironmentLabelService, shared.readEnvironmentLabel),
    Layer.succeed(IdSource, ids),
    Layer.succeed(FilePreferenceStore, filePreference),
    Layer.succeed(ProjectFolderReader, projectFolderReader),
    Layer.succeed(BrowseProjectFoldersOptions, {
      home: settings.projectHome,
      ...limits.folders,
    }),
    Layer.succeed(SetFilePreferenceOptions, limits.filePreferences),
    Layer.succeed(CollectAbsentWorktreesOptions, limits.presence),
  );
  const services = Layer.mergeAll(
    SaveWalkthroughSettingsService.layer,
    ReadProjectWalkthroughsService.layer,
    ListProjectWorktreesService.layer,
    DeleteWorktreeService.layer,
    UpdateProjectAvailabilityService.layer,
    CheckProjectService.layer,
    RecordWorktreePresenceService.layer,
    RecordWorktreeCatalogService.layer,
    ReadWorktreeActivityService.layer,
    RecordWorktreeActivityService.layer,
    InspectProjectRepositoryService.layer,
    ReadRepositoryOriginService.layer,
    RegisterProjectService.layer,
    RenameProjectService.layer,
    FindProjectService.layer,
    ForgetProjectRecordsService.layer,
    RemoveProjectService.layer,
    BrowseProjectFoldersService.layer,
    ListFilePreferencesService.layer,
    SetFilePreferenceService.layer,
    ListExpiredWorktreesService.layer,
    CollectAbsentWorktreesService.layer,
  ).pipe(Layer.provideMerge(ports));
  const operations = Layer.mergeAll(
    ScanInventoryUseCase.layer,
    DateWorktreesUseCase.layer,
    RenameProjectUseCase.layer,
    SaveWalkthroughSettingsUseCase.layer,
    BrowseProjectFoldersUseCase.layer,
    ListFilePreferencesUseCase.layer,
    SetFilePreferenceUseCase.layer,
    CollectAbsentWorktreesUseCase.layer,
  ).pipe(Layer.provideMerge(services));
  const admission = Layer.mergeAll(
    InventoryScanCoordinator.layer,
    WorktreeDatingCoordinator.layer,
  ).pipe(Layer.provideMerge(operations));
  const application = Layer.mergeAll(
    Layer.effect(InventoryScan, InventoryScanCoordinator),
    Layer.effect(WorktreeDating, WorktreeDatingCoordinator),
  ).pipe(Layer.provideMerge(admission));
  const layer4 = Layer.mergeAll(
    CheckWorktreeUseCase.layer,
    RemoveProjectUseCase.layer,
  ).pipe(Layer.provideMerge(application));
  const layer5 = Layer.mergeAll(
    Layer.effect(CheckWorktreeUseCasePort, CheckWorktreeUseCase),
  ).pipe(Layer.provideMerge(layer4));
  const layer6 = Layer.mergeAll(WorktreeAccess.layer).pipe(
    Layer.provideMerge(layer5),
  );
  const layer7 = Layer.mergeAll(DeleteWorktreeUseCase.layer).pipe(
    Layer.provideMerge(layer6),
  );
  const layer9 = Layer.mergeAll(
    ReadInventoryUseCase.layer,
    RegisterProjectUseCase.layer,
  ).pipe(Layer.provideMerge(layer7));
  return Effect.gen(function* () {
    const reads = Layer.effect(
      ReadInventoryUseCasePort,
      ReadInventoryUseCase,
    ).pipe(Layer.provideMerge(layer9));
    const runtime = yield* Layer.build(
      RefreshInventoryUseCase.layer.pipe(Layer.provideMerge(reads)),
    );
    return yield* Effect.gen(function* () {
      const useCases = {
        readInventory: yield* ReadInventoryUseCase,
        scanInventory: yield* InventoryScanCoordinator,
        dateWorktrees: yield* WorktreeDatingCoordinator,
        checkWorktree: yield* CheckWorktreeUseCase,
        registerProject: yield* RegisterProjectUseCase,
        renameProject: yield* RenameProjectUseCase,
        saveWalkthroughSettings: yield* SaveWalkthroughSettingsUseCase,
        removeProject: yield* RemoveProjectUseCase,
        deleteWorktree: yield* DeleteWorktreeUseCase,
        browseProjectFolders: yield* BrowseProjectFoldersUseCase,
        listFilePreferences: yield* ListFilePreferencesUseCase,
        setFilePreference: yield* SetFilePreferenceUseCase,
        collectAbsentWorktrees: yield* CollectAbsentWorktreesUseCase,
      };
      return {
        ...useCases,
        routes: projectsRoutes({
          ...useCases,
          refreshInventory: yield* RefreshInventoryUseCase,
        }),
      };
    }).pipe(Effect.provideContext(runtime));
  });
}
