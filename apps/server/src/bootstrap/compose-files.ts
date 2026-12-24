import { Logger } from '../ports/logger.ts';
import { EventPublisher } from '../ports/event-publisher.ts';
import { LaneKeys } from '../runtime/lane-keys.ts';
import { Lanes } from '../runtime/lanes.ts';
import { WorktreeConsistencyProbe } from '../ports/worktree-consistency-probe.ts';
import {
  ListDirectoryOptions,
  FileReader,
  ReadTextFileOptions,
  ReadFileAssetOptions,
  ReadPreviewAssetsOptions,
  EditFileOptions,
} from '@porcelain/files/ports';
import { Effect, Layer } from 'effect';
import {
  EditFileService,
  ListDirectoryService,
  ListWorktreePathsService,
  ReadFileAssetService,
  ReadFileVersionService,
  ReadPreviewAssetsService,
  ReadPreviewFileService,
  ReadTextFileService,
  SearchTextService,
} from '@porcelain/files/services';
import { gitDirectoryName, temporaryWriteName } from '@porcelain/kernel/rules';
import { filesystemDirectoryReaderLayer } from '../adapters/files/filesystem-directory-reader.ts';
import { filesystemFileWriterLayer } from '../adapters/files/filesystem-file-writer.ts';
import { gitIgnoredEntriesReaderLayer } from '../adapters/files/git-ignored-entries-reader.ts';
import { gitStoredFileReaderLayer } from '../adapters/files/git-stored-file-reader.ts';
import { gitWorktreePathsReaderLayer } from '../adapters/files/git-worktree-paths-reader.ts';
import { gitTextSearcherLayer } from '../adapters/files/git-text-searcher.ts';
import { filesystemPreviewFileReaderLayer } from '../adapters/files/filesystem-file-reader.ts';
import { previewFileTickets } from '../http/hooks/preview-file-ticket.ts';
import { ReadPreviewFileUseCase } from '../use-cases/files/read-preview-file.ts';
import { filesRoutes } from '../http/routes/files/files-api.ts';
import { CheckWorktreeUseCasePort } from '../ports/check-worktree-use-case-port.ts';
import { InvalidateReviewedMarksUseCasePort } from '../ports/invalidate-reviewed-marks-use-case-port.ts';
import { WorktreeAccess } from '../runtime/worktree-access.ts';
import { EditFileUseCase } from '../use-cases/files/edit-file.ts';
import { ListDirectoryUseCase } from '../use-cases/files/list-directory.ts';
import { ListWorktreePathsUseCase } from '../use-cases/files/list-worktree-paths.ts';
import { ReadFileAssetUseCase } from '../use-cases/files/read-file-asset.ts';
import { ReadFileVersionUseCase } from '../use-cases/files/read-file-version.ts';
import { ReadPreviewAssetsUseCase } from '../use-cases/files/read-preview-assets.ts';
import { ReadTextFileUseCase } from '../use-cases/files/read-text-file.ts';
import { SearchTextUseCase } from '../use-cases/files/search-text.ts';
import { type ComposeContext } from './compose-context.ts';
import { type Shared } from './compose-shared.ts';

type FilesDependencies = {
  shared: Shared;
  checkWorktree: CheckWorktreeUseCasePort;
  invalidateReviewedMarks: InvalidateReviewedMarksUseCasePort;
};

export function composeFiles(
  context: ComposeContext,
  dependencies: FilesDependencies,
) {
  const { laneKeys, events, logger } = context;
  const { limits } = context.settings;
  const { worktreeAccess, fileReader } = dependencies.shared;
  const { lanes } = context;
  const tickets = previewFileTickets();
  const ports = Layer.mergeAll(
    Layer.succeed(CheckWorktreeUseCasePort, dependencies.checkWorktree),
    Layer.succeed(
      WorktreeConsistencyProbe,
      dependencies.shared.confirmWorktree,
    ),
    Layer.succeed(Lanes, lanes),
    Layer.succeed(LaneKeys, laneKeys),
    filesystemDirectoryReaderLayer(worktreeAccess, {
      gitDirectory: gitDirectoryName(),
    }),
    gitIgnoredEntriesReaderLayer(worktreeAccess, limits.git),
    Layer.succeed(ListDirectoryOptions, limits.files.listDirectory),
    Layer.succeed(ReadTextFileService, dependencies.shared.readTextFileService),
    Layer.succeed(FileReader, fileReader),
    Layer.succeed(ReadTextFileOptions, limits.files.readTextFile),
    gitStoredFileReaderLayer(dependencies.shared.openInspection),
    filesystemPreviewFileReaderLayer(worktreeAccess),
    Layer.succeed(ReadFileAssetOptions, limits.files.readFileAsset),
    Layer.succeed(ReadPreviewAssetsOptions, limits.files.readPreviewAssets),
    filesystemFileWriterLayer(worktreeAccess, {
      ...limits.files.permissions,
      temporaryName: temporaryWriteName,
    }),
    Layer.succeed(EditFileOptions, limits.files.editFile),
    Layer.succeed(
      InvalidateReviewedMarksUseCasePort,
      dependencies.invalidateReviewedMarks,
    ),
    Layer.succeed(EventPublisher, events),
    Layer.succeed(Logger, logger),
    gitWorktreePathsReaderLayer(worktreeAccess, limits.git),
    gitTextSearcherLayer(worktreeAccess, limits.git),
  );
  const services = Layer.mergeAll(
    WorktreeAccess.layer,
    ListDirectoryService.layer,
    ReadFileAssetService.layer,
    ReadFileVersionService.layer,
    ReadPreviewAssetsService.layer,
    ReadPreviewFileService.layer,
    EditFileService.layer,
    ListWorktreePathsService.layer,
    SearchTextService.layer,
  ).pipe(Layer.provideMerge(ports));
  const operations = Layer.mergeAll(
    ListDirectoryUseCase.layer,
    ReadTextFileUseCase.layer,
    ReadFileAssetUseCase.layer,
    ReadFileVersionUseCase.layer,
    ReadPreviewAssetsUseCase.layer,
    ReadPreviewFileUseCase.layer,
    EditFileUseCase.layer,
    ListWorktreePathsUseCase.layer,
    SearchTextUseCase.layer,
  ).pipe(Layer.provideMerge(services));
  return Effect.gen(function* () {
    const runtime = yield* Layer.build(operations);
    return yield* Effect.gen(function* () {
      const useCases = {
        listDirectory: yield* ListDirectoryUseCase,
        readTextFile: yield* ReadTextFileUseCase,
        readFileAsset: yield* ReadFileAssetUseCase,
        readFileVersion: yield* ReadFileVersionUseCase,
        readPreviewAssets: yield* ReadPreviewAssetsUseCase,
        readPreviewFile: yield* ReadPreviewFileUseCase,
        editFile: yield* EditFileUseCase,
        listWorktreePaths: yield* ListWorktreePathsUseCase,
        searchText: yield* SearchTextUseCase,
      };
      return { routes: filesRoutes(useCases, limits.http, tickets), tickets };
    }).pipe(Effect.provideContext(runtime));
  });
}
