import { gitWalkthroughHeadReaderLayer } from '../adapters/walkthroughs/git-walkthrough-head-reader.ts';
import { ReadWalkthroughWriterSettingsUseCase } from '../use-cases/walkthroughs/read-walkthrough-writer-settings.ts';
import { ChangeWriterProfileUseCase } from '../use-cases/walkthroughs/change-writer-profile.ts';
import { ChangeWriterProfileService } from '@porcelain/walkthroughs/services';
import { SaveDefaultWalkthroughWriterUseCase } from '../use-cases/walkthroughs/save-default-walkthrough-writer.ts';
import type { ghPullRequestReaderLayer } from '../adapters/reviews/gh-pull-request-reader.ts';
import { QueueWalkthroughUseCase } from '../use-cases/walkthroughs/queue-walkthrough.ts';
import { QueueWalkthroughUseCasePort } from '../ports/queue-walkthrough-use-case-port.ts';
import { ListProjectPullRequestsUseCasePort } from '../ports/list-project-pull-requests-use-case-port.ts';
import { ReadInventoryUseCasePort } from '../ports/read-inventory-use-case-port.ts';
import type { ReadInventoryUseCase } from '../use-cases/projects/read-inventory.ts';
import type { ListProjectPullRequestsUseCase } from '../use-cases/reviews/list-project-pull-requests.ts';
import { PollAutomaticWalkthroughsUseCase } from '../use-cases/walkthroughs/poll-automatic-walkthroughs.ts';
import { Context, Effect, Layer } from 'effect';
import { NodeServices } from '@effect/platform-node';
import {
  ReadWalkthroughWriterSettingsService,
  SaveDefaultWalkthroughWriterService,
  WriteWalkthroughService,
  BeginWalkthroughService,
  StartWalkthroughService,
  ResolveWalkthroughWriterService,
  ReadWalkthroughService,
  ReadWalkthroughTargetService,
  ReadWalkthroughAssetService,
  ListWalkthroughConversationsService,
  AddWalkthroughMessageService,
  RetryWalkthroughAnswerService,
  DecideWalkthroughCallService,
  OpenWalkthroughService,
  AnswerWalkthroughMessageService,
  AddOverviewService,
  BeginClaimCheckService,
  ReadOverviewPageService,
  CheckClaimsService,
} from '@porcelain/walkthroughs/services';
import {
  OverviewStore,
  WalkthroughStore,
  WalkthroughModelReader,
  WalkthroughInventoryReader,
} from '@porcelain/walkthroughs/ports';
import {
  BranchRangeReader,
  ChangeStatusReader,
} from '@porcelain/changes/ports';
import {
  ReadBranchChangesService,
  ReadBranchPatchesService,
} from '@porcelain/changes/services';
import { FindWorktreeForPathService } from '@porcelain/projects/services';
import { GitHubAccountStore } from '@porcelain/reviews/ports';
import { gitWalkthroughSourceReaderLayer } from '../adapters/walkthroughs/git-walkthrough-source-reader.ts';
import { AnnounceWalkthroughUseCase } from '../use-cases/walkthroughs/announce-walkthrough.ts';
import { NotifyWalkthroughReadyUseCasePort } from '../ports/notify-walkthrough-ready-use-case-port.ts';
import { AnnounceWalkthroughUseCasePort } from '../ports/announce-walkthrough-use-case-port.ts';
import { IdSource } from '@porcelain/kernel/ports';
import { CheckWorktreeUseCasePort } from '../ports/check-worktree-use-case-port.ts';
import { WorktreeConsistencyProbe } from '../ports/worktree-consistency-probe.ts';
import { Lanes } from '../runtime/lanes.ts';
import { LaneKeys } from '../runtime/lane-keys.ts';
import { WorktreeAccess } from '../runtime/worktree-access.ts';
import { EventPublisher } from '../ports/event-publisher.ts';
import { ClaimCheckWorkflow } from '../runtime/claim-check-workflow.ts';
import { WalkthroughWorkflow } from '../runtime/walkthrough-workflow.ts';
import {
  cliClaimCheckerLayer,
  cliWalkthroughWriterLayer,
} from '@porcelain/agents/walkthrough-writing';
import { filesystemTranscriptReaderLayer } from '../adapters/walkthroughs/filesystem-transcript-reader.ts';
import { githubEvidenceReaderLayer } from '../adapters/walkthroughs/github-evidence-reader.ts';
import { StartWalkthroughUseCase } from '../use-cases/walkthroughs/start-walkthrough.ts';
import { ReadWalkthroughUseCase } from '../use-cases/walkthroughs/read-walkthrough.ts';
import { ReadWalkthroughAssetUseCase } from '../use-cases/walkthroughs/read-walkthrough-asset.ts';
import { ListWalkthroughConversationsUseCase } from '../use-cases/walkthroughs/list-walkthrough-conversations.ts';
import { AddWalkthroughMessageUseCase } from '../use-cases/walkthroughs/add-walkthrough-message.ts';
import { RetryWalkthroughAnswerUseCase } from '../use-cases/walkthroughs/retry-walkthrough-answer.ts';
import { DecideWalkthroughCallUseCase } from '../use-cases/walkthroughs/decide-walkthrough-call.ts';
import { OpenWalkthroughUseCase } from '../use-cases/walkthroughs/open-walkthrough.ts';
import { AddWalkthroughOverviewUseCase } from '../use-cases/walkthroughs/add-walkthrough-overview.ts';
import { CheckWalkthroughClaimsUseCase } from '../use-cases/walkthroughs/check-walkthrough-claims.ts';
import { ReadWalkthroughOverviewUseCase } from '../use-cases/walkthroughs/read-walkthrough-overview.ts';
import { ReadWalkthroughPageUseCase } from '../use-cases/walkthroughs/read-walkthrough-page.ts';
import { RemoveWalkthroughOverviewUseCase } from '../use-cases/walkthroughs/remove-walkthrough-overview.ts';
import {
  overviewRoutes,
  ownerOverviewRoutes,
} from '../http/routes/walkthroughs/overview-api.ts';
import { walkthroughsRoutes } from '../http/routes/walkthroughs/walkthroughs-api.ts';
import { agentCommand } from '../config/agent-command.ts';
import { AgentCommand } from '../ports/agent-command.ts';
import type { ComposeContext } from './compose-context.ts';
import type { Shared } from './compose-shared.ts';
import type { Stores } from './compose-stores.ts';
export function composeWalkthroughs(
  context: ComposeContext,
  shared: Shared,
  stores: Stores,
  walkthroughModels: WalkthroughModelReader,
  checkWorktree: CheckWorktreeUseCasePort,
  inventory: Context.Service.Shape<typeof ReadInventoryUseCase>,
  pulls: Context.Service.Shape<typeof ListProjectPullRequestsUseCase>,
  githubReader: typeof ghPullRequestReaderLayer,
  notifyWalkthroughReady: NotifyWalkthroughReadyUseCasePort,
  version: string | undefined,
) {
  const modelReader = Layer.succeed(WalkthroughModelReader, walkthroughModels);
  const agentSettings = {
    profiles: stores.walkthroughs.readProfiles,
    processGroup: context.settings.limits.agents.processGroup,
  };
  const ports = Layer.mergeAll(
    modelReader,
    gitWalkthroughHeadReaderLayer(context.settings.limits.git).pipe(
      Layer.provide(
        Layer.succeed(ChangeStatusReader, shared.changeStatusReader),
      ),
    ),
    Layer.succeed(WalkthroughStore, stores.walkthroughs),
    Layer.succeed(OverviewStore, stores.overviews),
    Layer.succeed(ReadInventoryUseCasePort, inventory),
    Layer.succeed(WalkthroughInventoryReader, stores.walkthroughInventory),
    Layer.succeed(Lanes, context.lanes),
    Layer.succeed(LaneKeys, context.laneKeys),
    WorktreeAccess.layer.pipe(
      Layer.provide(
        Layer.mergeAll(
          Layer.succeed(CheckWorktreeUseCasePort, checkWorktree),
          Layer.succeed(WorktreeConsistencyProbe, shared.confirmWorktree),
          Layer.succeed(Lanes, context.lanes),
          Layer.succeed(LaneKeys, context.laneKeys),
        ),
      ),
    ),
    Layer.succeed(BranchRangeReader, shared.branchRangeReader),
    Layer.succeed(ChangeStatusReader, shared.changeStatusReader),
    Layer.succeed(EventPublisher, context.events),
    Layer.succeed(NotifyWalkthroughReadyUseCasePort, notifyWalkthroughReady),
    Layer.succeed(IdSource, context.ids),
    Layer.succeed(AgentCommand, {
      command: agentCommand(context.settings, version),
    }),
    gitWalkthroughSourceReaderLayer(context.settings.limits.git).pipe(
      Layer.provide(Layer.succeed(BranchRangeReader, shared.branchRangeReader)),
    ),
    AnnounceWalkthroughUseCase.layer.pipe(
      Layer.provide(Layer.succeed(EventPublisher, context.events)),
      Layer.provideMerge(Layer.empty),
    ),
    filesystemTranscriptReaderLayer(),
    Layer.mergeAll(
      cliWalkthroughWriterLayer(agentSettings),
      cliClaimCheckerLayer(agentSettings),
    ).pipe(Layer.provide(modelReader)),
    githubEvidenceReaderLayer(context.settings.limits.git).pipe(
      Layer.provide(
        Layer.mergeAll(
          githubReader(context.settings.limits.git, context.githubAccess),
          Layer.succeed(GitHubAccountStore, stores.githubAccounts),
        ),
      ),
    ),
  ).pipe(Layer.provide(NodeServices.layer));
  const services = Layer.mergeAll(
    ReadWalkthroughWriterSettingsService.layer,
    ChangeWriterProfileService.layer,
    SaveDefaultWalkthroughWriterService.layer,
    BeginWalkthroughService.layer,
    WriteWalkthroughService.layer,
    StartWalkthroughService.layer,
    ReadWalkthroughAssetService.layer,
    ListWalkthroughConversationsService.layer,
    AddWalkthroughMessageService.layer,
    RetryWalkthroughAnswerService.layer,
    DecideWalkthroughCallService.layer,
    OpenWalkthroughService.layer,
    AnswerWalkthroughMessageService.layer,
    AddOverviewService.layer,
    BeginClaimCheckService.layer,
    ReadOverviewPageService.layer,
    CheckClaimsService.layer,
    FindWorktreeForPathService.layer,
    ReadBranchPatchesService.layer.pipe(
      Layer.provideMerge(ReadBranchChangesService.layer),
    ),
    Layer.effect(AnnounceWalkthroughUseCasePort, AnnounceWalkthroughUseCase),
  ).pipe(
    Layer.provide(ResolveWalkthroughWriterService.layer),
    Layer.provideMerge(ReadWalkthroughService.layer),
    Layer.provideMerge(ReadWalkthroughTargetService.layer),
    Layer.provideMerge(ports),
  );
  const workflow = Layer.mergeAll(
    WalkthroughWorkflow.layer,
    ClaimCheckWorkflow.layer,
  ).pipe(Layer.provideMerge(services));
  const operations = Layer.mergeAll(
    ReadWalkthroughWriterSettingsUseCase.layer,
    ChangeWriterProfileUseCase.layer,
    SaveDefaultWalkthroughWriterUseCase.layer,
    QueueWalkthroughUseCase.layer,
    ReadWalkthroughUseCase.layer,
    ReadWalkthroughAssetUseCase.layer,
    ListWalkthroughConversationsUseCase.layer,
    AddWalkthroughMessageUseCase.layer,
    RetryWalkthroughAnswerUseCase.layer,
    DecideWalkthroughCallUseCase.layer,
    OpenWalkthroughUseCase.layer,
    AddWalkthroughOverviewUseCase.layer,
    ReadWalkthroughOverviewUseCase.layer,
    ReadWalkthroughPageUseCase.layer,
    RemoveWalkthroughOverviewUseCase.layer,
    CheckWalkthroughClaimsUseCase.layer,
  ).pipe(Layer.provideMerge(workflow));
  const queued = Layer.effect(
    QueueWalkthroughUseCasePort,
    QueueWalkthroughUseCase,
  ).pipe(Layer.provideMerge(operations));
  const starts = StartWalkthroughUseCase.layer.pipe(Layer.provideMerge(queued));
  return Effect.gen(function* () {
    const runtime = yield* Layer.build(
      PollAutomaticWalkthroughsUseCase.layer.pipe(
        Layer.provideMerge(starts),
        Layer.provide(Layer.succeed(ListProjectPullRequestsUseCasePort, pulls)),
      ),
    );
    const useCases = {
      writerSettings: Context.get(
        runtime,
        ReadWalkthroughWriterSettingsUseCase,
      ),
      changeProfile: Context.get(runtime, ChangeWriterProfileUseCase),
      saveDefaultWriter: Context.get(
        runtime,
        SaveDefaultWalkthroughWriterUseCase,
      ),
      start: Context.get(runtime, StartWalkthroughUseCase),
      read: Context.get(runtime, ReadWalkthroughUseCase),
      asset: Context.get(runtime, ReadWalkthroughAssetUseCase),
      conversations: Context.get(runtime, ListWalkthroughConversationsUseCase),
      addMessage: Context.get(runtime, AddWalkthroughMessageUseCase),
      retryAnswer: Context.get(runtime, RetryWalkthroughAnswerUseCase),
      decideCall: Context.get(runtime, DecideWalkthroughCallUseCase),
      open: Context.get(runtime, OpenWalkthroughUseCase),
    };
    const provideUseCases = Layer.provide(Layer.succeedContext(runtime));
    return {
      poll: Context.get(runtime, PollAutomaticWalkthroughsUseCase),
      routes: Layer.mergeAll(
        walkthroughsRoutes(useCases),
        overviewRoutes.pipe(provideUseCases),
      ),
      owner: ownerOverviewRoutes(context.settings.limits.http).pipe(
        provideUseCases,
      ),
      workflow: Context.get(runtime, WalkthroughWorkflow),
      claimChecks: Context.get(runtime, ClaimCheckWorkflow),
    };
  });
}
