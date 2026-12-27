import { DiffOrganizer } from '@porcelain/changes/ports';
import { processDiffOrganizerLayer } from '../adapters/changes/process-diff-organizer.ts';
import { WalkthroughModelReader } from '@porcelain/walkthroughs/ports';
import { installedWalkthroughModelReaderLayer } from '@porcelain/agents/walkthrough-writing';
import { ghPullRequestReaderLayer } from '../adapters/reviews/gh-pull-request-reader.ts';
import { makeGitHubAccessMemo } from '../adapters/reviews/github-access-memo.ts';
import { IdSource } from '@porcelain/kernel/ports';
import { PushSender } from '../ports/push-sender.ts';
import { expoPushSenderLayer } from '../adapters/access/expo-push-sender.ts';
import { DeviceConnectionStore } from '../ports/device-connection-store.ts';
import { TunnelConnectionStore } from '../ports/tunnel-connection-store.ts';
import { OwnerProbe } from '../ports/owner-probe.ts';
import {
  CommitDraftSource,
  CommitModelReader,
} from '@porcelain/git-actions/ports';
import { Logger } from '../ports/logger.ts';
import { EventPublisher } from '../ports/event-publisher.ts';
import { AnnounceWorktreeChangeUseCasePort } from '../ports/announce-worktree-change-use-case-port.ts';
import { InventoryScan } from '../ports/inventory-scan.ts';
import { InvalidateReviewedMarksUseCasePort } from '../ports/invalidate-reviewed-marks-use-case-port.ts';
import { LaneOptions } from '../ports/lane-options.ts';
import {
  ProjectFolderReader,
  WorktreeCatalogStore,
} from '@porcelain/projects/ports';
import { Context, Duration, Effect, Layer, Clock, identity } from 'effect';
import { storageLayer } from '@porcelain/storage';
import { NodeServices, NodeHttpClient } from '@effect/platform-node';
import { cachedDeviceStoreLayer } from '../adapters/access/cached-device-store.ts';
import { cachedRemoteAccessStoreLayer } from '../adapters/access/cached-remote-access-store.ts';
import { releaseInOrder } from '../runtime/release-in-order.ts';
import {
  ServerComponents,
  openServerResources,
} from '../runtime/server-resources.ts';
import { type Server } from 'node:http';
import { join } from 'node:path';
import {
  NetworkAddressReader,
  RouteListenerRunner,
  TunnelProbe,
  RouteStateStore,
  PairingReachReader,
  RuntimeStatusReader,
} from '@porcelain/access/ports';
import {
  CommitPlanner,
  CodexProvider,
  ClaudeProvider,
} from '@porcelain/agents/commit-planning';
import { readGitVersion } from '@porcelain/git/discovery';
import { ConfirmWorktreeService } from '@porcelain/projects/services';
import { gitDirectoryName, isTemporaryWrite } from '@porcelain/kernel/rules';
import { deriveWorktreeId } from '@porcelain/projects/rules';
import { socketOwnerProbeLayer } from '../adapters/access/socket-owner-probe.ts';
import { inMemoryDeviceConnectionStoreLayer } from '../adapters/access/in-memory-device-connection-store.ts';
import { httpPairingReachReaderLayer } from '../adapters/access/http-pairing-reach-reader.ts';
import { httpRouteListenerRunnerLayer } from '../adapters/access/http-route-listener-runner.ts';
import { httpTunnelProbeLayer } from '../adapters/access/http-tunnel-probe.ts';
import { inMemoryTunnelConnectionStoreLayer } from '../adapters/access/in-memory-tunnel-connection-store.ts';
import { macNetworkAddressReaderLayer } from '../adapters/access/mac-network-address-reader.ts';
import { readNetworkPlatform } from '../config/network-platform.ts';
import { osNetworkAddressReaderLayer } from '../adapters/access/os-network-address-reader.ts';
import { processRuntimeStatusReaderLayer } from '../adapters/access/process-runtime-status-reader.ts';
import { parcelWorktreeWatcherLayer } from '../adapters/events/parcel-worktree-watcher.ts';
import { webSocketEventPublisherLayer } from '../adapters/events/web-socket-event-publisher.ts';
import { processCommitDraftSourceLayer } from '../adapters/git-actions/process-commit-draft-source.ts';
import { processCommitModelReaderLayer } from '../adapters/git-actions/process-commit-model-reader.ts';
import { filesystemProjectFolderReaderLayer } from '../adapters/projects/filesystem-project-folder-reader.ts';
import { inMemoryWorktreeCatalogStoreLayer } from '../adapters/projects/in-memory-worktree-catalog-store.ts';
import { randomIdSourceLayer } from '../adapters/runtime/random-id-source.ts';
import { StderrLogger } from '../adapters/runtime/stderr-logger.ts';
import { traceFileLayer } from '../adapters/runtime/trace-file.ts';
import { nodeEventLoopSamplerLayer } from '../adapters/runtime/node-event-loop-sampler.ts';
import { stallWatchLayer } from '../runtime/stall-watch.ts';
import { TRACE_DIRECTORY, TRACE_FILE } from '../runtime/trace-entry.ts';
import { openServiceLogTrimmer } from '../adapters/runtime/service-log-trimmer.ts';
import { filesystemWebRootReaderLayer } from '../adapters/web/filesystem-web-root-reader.ts';
import { operationDeadline } from '../config/operation-deadline.ts';
import { type Limits } from '../config/limits.ts';
import { createOwnerServer } from '../http/owner-server.ts';
import { composeComments } from './compose-comments.ts';
import { deviceCookieName } from '../http/hooks/device-cookie.ts';
import { createNetworkServer } from '../http/server.ts';
import { makeIntervalJob, jobSequence } from '../runtime/interval-job.ts';
import { type Job } from '../ports/job.ts';
import { WebRootReader } from '../ports/web-root-reader.ts';
import { Observability } from '../runtime/observability.ts';
import { LaneKeys } from '../runtime/lane-keys.ts';
import { Lanes } from '../runtime/lanes.ts';
import { LiveConnections } from '../runtime/live-updates/live-connections.ts';
import type { LiveConnector } from '../ports/live-connector.ts';
import { WatchWorktrees } from '../runtime/live-updates/watch-worktrees.ts';
import { LiveRevision } from '../ports/live-revision.ts';
import { AnnounceWorktreeChangeUseCase } from '../use-cases/files/announce-worktree-change.ts';
import type { ServerSettings } from '../config/server-settings.ts';
import { type ServerHost } from '../ports/server-host.ts';
import {
  startApplication,
  type OpenServer,
} from '../runtime/start-application.ts';
import { composeWalkthroughs } from './compose-walkthroughs.ts';
import { composeAccess } from './compose-access.ts';
import { composeChanges } from './compose-changes.ts';
import { type ComposeContext } from './compose-context.ts';
import { composeFiles } from './compose-files.ts';
import { composeGitActions } from './compose-git-actions.ts';
import { composeProjects } from './compose-projects.ts';
import { composeReviews } from './compose-reviews.ts';
import { composeShared } from './compose-shared.ts';
import { composeStores } from './compose-stores.ts';

type RemoteRouteAdapters = {
  githubReader: typeof ghPullRequestReaderLayer;
  networkAddressReader: (
    limits: Limits['access']['networkDiscovery'],
  ) => Layer.Layer<
    '@porcelain/access/NetworkAddressReader',
    never,
    | Layer.Services<ReturnType<typeof macNetworkAddressReaderLayer>>
    | Layer.Services<typeof osNetworkAddressReaderLayer>
  >;
  routeListenerRunner: (
    target: () => Server,
  ) => Layer.Layer<'@porcelain/access/RouteListenerRunner'>;
  tunnelProbe: (options: {
    timeoutMs: number;
  }) => Layer.Layer<
    '@porcelain/access/TunnelProbe',
    never,
    Layer.Services<ReturnType<typeof httpTunnelProbeLayer>>
  >;
};

class ServerFoundation extends Context.Service<
  ServerFoundation,
  {
    readonly gitVersion: Buffer;
  }
>()('@porcelain/server/ServerFoundation') {}

function serverResources(
  adapters: RemoteRouteAdapters,
  liveConnector: (connector: LiveConnector) => LiveConnector,
  host: ServerHost,
  input: Parameters<OpenServer>[0],
) {
  const metadata = Layer.effect(
    ServerFoundation,
    Effect.gen(function* () {
      yield* Effect.addFinalizer(() => host.serviceUpdateRunner.close());
      const { settings } = input;
      const { limits } = settings;
      const gitVersion = yield* readGitVersion(limits.git).pipe(Effect.orDie);
      return { gitVersion };
    }),
  ).pipe(Layer.provide(NodeServices.layer));
  const persistence = Layer.mergeAll(
    cachedDeviceStoreLayer,
    cachedRemoteAccessStoreLayer,
  ).pipe(
    Layer.provideMerge(
      storageLayer(input.settings.dataDirectory, {
        busyTimeoutMs: input.settings.limits.storage.busyTimeoutMs,
      }).pipe(Layer.provide(NodeServices.layer)),
    ),
  );
  const { limits, dataDirectory } = input.settings;
  const traceFile = traceFileLayer({
    path: join(dataDirectory, TRACE_DIRECTORY, TRACE_FILE),
    maxBytes: limits.serverLogBytes,
    flushEvery: limits.trace.flushEvery,
  }).pipe(Layer.provide(NodeServices.layer));
  const logging = Layer.mergeAll(
    StderrLogger.layer,
    stallWatchLayer({
      tickEvery: limits.trace.stallTickEvery,
      sampleEvery: limits.trace.stallSampleEvery,
      thresholdMs: limits.trace.stallThresholdMs,
    }).pipe(Layer.provide(nodeEventLoopSamplerLayer)),
  ).pipe(
    Layer.provideMerge(Observability.layer),
    Layer.provideMerge(traceFile),
  );
  const foundation = Layer.mergeAll(
    metadata,
    persistence,
    NodeServices.layer,
    NodeHttpClient.layerFetch,
    logging,
    inMemoryWorktreeCatalogStoreLayer,
    randomIdSourceLayer,
    inMemoryDeviceConnectionStoreLayer,
    inMemoryTunnelConnectionStoreLayer,
  );
  const components = Layer.effect(
    ServerComponents,
    Effect.acquireRelease(
      Effect.gen(function* () {
        const { settings } = input;
        const { limits } = settings;
        const { gitVersion } = yield* ServerFoundation;
        const worktreeId = (projectId: string, metadataIdentity: string) =>
          deriveWorktreeId(
            projectId,
            metadataIdentity,
            limits.projects.worktreeIds.length,
          );
        const stores = yield* composeStores(limits);
        const catalog = yield* WorktreeCatalogStore;
        const clock = yield* Clock.Clock;
        const laneContext = yield* Layer.build(Lanes.layer).pipe(
          Effect.provideService(LaneOptions, {
            deadlineMs: () =>
              Duration.toMillis(
                operationDeadline(catalog.listObservations().length, limits),
              ),
            readCapacity: limits.lanes.readCapacity,
            consistency: yield* ConfirmWorktreeService.pipe(
              Effect.provide(ConfirmWorktreeService.layer),
              Effect.provideService(WorktreeCatalogStore, catalog),
            ),
          }),
        );
        const lanes = Context.get(laneContext, Lanes);
        const logger = yield* Logger;
        const observability = yield* Observability;
        const filesystemContext = yield* Layer.build(
          Layer.mergeAll(
            filesystemProjectFolderReaderLayer({
              gitDirectory: gitDirectoryName(),
            }),
            filesystemWebRootReaderLayer(settings.webRoot),
          ),
        );
        const liveContext = yield* Layer.build(
          webSocketEventPublisherLayer.pipe(
            Layer.provideMerge(
              LiveConnections.layer(limits.liveUpdates.eventBuffer).pipe(
                Layer.provide(Layer.succeed(Logger, logger)),
              ),
            ),
          ),
        );
        const liveConnections = Context.get(liveContext, LiveConnections);
        const events = Context.get(liveContext, EventPublisher);
        const shared = yield* composeShared({
          settings,
          stores,
          catalog,
          gitVersion,
          clock,
        });
        const context: ComposeContext = {
          lanes,
          laneKeys: yield* LaneKeys.pipe(Effect.provide(LaneKeys.layer)),
          events,
          settings,
          clock,
          ids: yield* IdSource,
          logger,
          githubAccess: yield* makeGitHubAccessMemo,
        };
        const deviceConnections = yield* DeviceConnectionStore;
        const tunnelConnections = yield* TunnelConnectionStore;
        const remoteContext = yield* Layer.build(
          Layer.mergeAll(
            adapters.routeListenerRunner(() => network.server),
            adapters.networkAddressReader(limits.access.networkDiscovery),
            adapters.tunnelProbe({
              timeoutMs: limits.access.remoteAccess.probeTimeoutMs,
            }),
          ),
        );
        const routeListenerRunner = Context.get(
          remoteContext,
          RouteListenerRunner,
        );
        const accessContext = yield* Layer.build(
          Layer.mergeAll(
            httpPairingReachReaderLayer(input.pairingReach).pipe(
              Layer.provide(Layer.succeed(RouteStateStore, stores.routeStates)),
            ),
            processRuntimeStatusReaderLayer(input.runtimeStatus),
            expoPushSenderLayer,
          ),
        );
        const access = yield* composeAccess(context, {
          desktopSession: host.desktopSession,
          stores,
          shared,
          deviceConnections,
          pushSender: Context.get(accessContext, PushSender),
          tunnelConnections,
          pairingReachReader: Context.get(accessContext, PairingReachReader),
          runtimeStatusReader: Context.get(accessContext, RuntimeStatusReader),
          serviceUpdateRunner: host.serviceUpdateRunner,
          serverVersion: host.version,
          networkAddressReader: Context.get(
            remoteContext,
            NetworkAddressReader,
          ),
          routeListenerRunner,
          tunnelProbe: Context.get(remoteContext, TunnelProbe),
        });
        const walkthroughModels = Context.get(
          yield* Layer.build(
            installedWalkthroughModelReaderLayer(
              limits.agents,
              stores.walkthroughs.readProfiles,
            ).pipe(Layer.provide(NodeServices.layer)),
          ),
          WalkthroughModelReader,
        );
        const projects = yield* composeProjects(context, {
          walkthroughModels,
          stores,
          shared,
          worktreeId,
          projectFolderReader: Context.get(
            filesystemContext,
            ProjectFolderReader,
          ),
        });
        const { checkWorktree } = projects;
        const plannerContext = yield* Layer.build(
          Layer.mergeAll(
            processCommitDraftSourceLayer,
            processCommitModelReaderLayer,
            processDiffOrganizerLayer,
          ).pipe(
            Layer.provide(
              CommitPlanner.layer(
                limits.agents.plan,
                stores.walkthroughs.readProfiles,
              ).pipe(
                Layer.provide(
                  Layer.mergeAll(
                    CodexProvider.layer(limits.agents),
                    ClaudeProvider.layer(limits.agents),
                  ),
                ),
                Layer.provide(NodeServices.layer),
              ),
            ),
          ),
        );
        const changes = yield* composeChanges(context, {
          shared,
          checkWorktree,
          stores,
          walkthroughModels,
          diffOrganizer: Context.get(plannerContext, DiffOrganizer),
        });
        const reviews = yield* composeReviews(context, {
          githubReader: adapters.githubReader,
          stores,
          shared,
          checkWorktree,
          inventory: projects.scanInventory,
        });
        const announcements = yield* AnnounceWorktreeChangeUseCase.pipe(
          Effect.provide(AnnounceWorktreeChangeUseCase.layer),
          Effect.provideService(
            InvalidateReviewedMarksUseCasePort,
            reviews.invalidateReviewedMarks,
          ),
          Effect.provideService(EventPublisher, events),
          Effect.provideService(Logger, logger),
        );
        const watchContext = yield* Layer.build(
          WatchWorktrees.layer(limits.liveUpdates).pipe(
            Layer.provide(
              Layer.mergeAll(
                Layer.succeed(AnnounceWorktreeChangeUseCasePort, announcements),
                Layer.succeed(LiveRevision, liveConnections.revision),
                Layer.succeed(InventoryScan, projects.scanInventory),
                Layer.succeed(Logger, logger),
                parcelWorktreeWatcherLayer({
                  worktrees: shared.worktreeAccess,
                  projects: () => catalog.listObservations(),
                  gitDirectory: gitDirectoryName(),
                  isTemporaryWrite,
                  limits: limits.git,
                  host: { ...settings.watchHost, ...limits.fileWatcher },
                }).pipe(Layer.provide(NodeServices.layer)),
              ),
            ),
          ),
        );
        const worktreeWatches = Context.get(watchContext, WatchWorktrees);
        const files = yield* composeFiles(context, {
          shared,
          checkWorktree,
          invalidateReviewedMarks: reviews.invalidateReviewedMarks,
        });
        const gitActions = yield* composeGitActions(context, {
          walkthroughModels,
          stores,
          shared,
          checkWorktree,
          commitDraftSource: Context.get(plannerContext, CommitDraftSource),
          commitModelReader: Context.get(plannerContext, CommitModelReader),
          openWorktrees: worktreeWatches,
        });
        const walkthroughs = yield* composeWalkthroughs(
          context,
          shared,
          stores,
          walkthroughModels,
          checkWorktree,
          projects.readInventory,
          reviews.listProjectPullRequests,
          adapters.githubReader,
          access.notifyWalkthroughReady,
          host.version,
        );
        yield* walkthroughs.workflow.recover();
        yield* walkthroughs.claimChecks.recover();
        const comments = yield* composeComments(context, {
          stores,
          shared,
          checkWorktree,
          resolveProjectGitHub: reviews.resolveProjectGitHub,
          readInventory: projects.readInventory,
        });
        const jobs: readonly Job[] = [
          yield* makeIntervalJob(
            'automatic-walkthroughs',
            jobSequence([projects.scanInventory, walkthroughs.poll]),
            { atStart: true, every: Duration.minutes(5) },
            logger,
            observability,
          ),
          yield* makeIntervalJob(
            'scan-inventory',
            projects.scanInventory,
            { atStart: true, every: limits.jobs.scanInventory },
            logger,
            observability,
          ),
          yield* makeIntervalJob(
            'check-open-remotes',
            gitActions.checkOpenRemotes,
            { every: limits.jobs.checkOpenRemotes },
            logger,
            observability,
          ),
          yield* makeIntervalJob(
            'collect-absent-worktrees',
            projects.collectAbsentWorktrees,
            { every: limits.jobs.collectAbsentWorktrees },
            logger,
            observability,
          ),
          yield* makeIntervalJob(
            'flush-device-activity',
            access.flushDeviceActivity,
            { every: limits.jobs.flushDeviceActivity, atStop: true },
            logger,
            observability,
          ),
          yield* makeIntervalJob(
            'open-remote-routes',
            access.managedLan.trackJob(access.openRemoteRoutes),
            { atStart: true, every: limits.jobs.openRemoteRoutes },
            logger,
            observability,
          ),
          yield* makeIntervalJob(
            'close-remote-routes',
            access.closeRemoteRoutes,
            { atStop: true },
            logger,
            observability,
          ),
          yield* makeIntervalJob(
            'ping-live-clients',
            { execute: liveConnections.ping },
            { every: limits.liveUpdates.ping },
            logger,
            observability,
          ),
          yield* makeIntervalJob(
            'trim-service-logs',
            yield* openServiceLogTrimmer(
              settings.serviceLogDirectory,
              limits.serverLogBytes,
            ),
            { atStart: true, every: limits.jobs.trimServiceLogs },
            logger,
            observability,
          ),
        ];
        const useCases = {
          access,
          projects: projects.routes,
          files: files.routes,
          previewFileTickets: files.tickets,
          changes: changes.routes,
          reviews: Layer.mergeAll(reviews.routes, comments.routes),
          gitActions: gitActions.routes,
          walkthroughs: walkthroughs.routes,
        };
        const network = createNetworkServer({
          application: {
            ...useCases,
            liveUpdates: liveConnector(liveConnections),
            liveRevision: liveConnections.revision,
            worktreeWatches,
            deviceConnections,
            tunnelConnections,
          },
          settings,
          files: Context.get(filesystemContext, WebRootReader),
          logger,
          observability,
          deviceCookieName: deviceCookieName(
            yield* stores.environmentIdentity.environmentId(),
          ),
        });
        return {
          jobs,
          lanDisclosure: access.managedLan.lanDisclosure,
          network,
          owner: createOwnerServer({
            application: {
              ...useCases,
              comments: { owner: comments.owner },
              projects: { owner: projects.owner },
              overview: { owner: walkthroughs.owner },
            },
            logger,
            observability,
            limits,
          }),
          close: () =>
            releaseInOrder([
              routeListenerRunner.close({ route: 'lan' }),
              routeListenerRunner.close({ route: 'tailnet' }),
              worktreeWatches.close(),
              liveConnections.close(),
              walkthroughs.workflow.stop(),
              walkthroughs.claimChecks.stop(),
              lanes.close(),
              gitActions.gitActionWorkflow.stop(),
            ]),
        };
      }),
      (opened) => opened.close(),
    ),
  );
  return components.pipe(Layer.provide(foundation));
}

const openServerWith =
  (
    adapters: RemoteRouteAdapters,
    liveConnector: (connector: LiveConnector) => LiveConnector,
    host: ServerHost,
  ): OpenServer =>
  (input) =>
    openServerResources(serverResources(adapters, liveConnector, host, input));

export const composeServerWithLiveConnector =
  (liveConnector: (connector: LiveConnector) => LiveConnector) =>
  (adapters: RemoteRouteAdapters) =>
  (settings: ServerSettings, host: ServerHost) =>
    Effect.gen(function* () {
      const ownerContext = yield* Layer.build(socketOwnerProbeLayer);
      return yield* startApplication(settings, {
        openServer: openServerWith(adapters, liveConnector, host),
        ownerProbe: Context.get(ownerContext, OwnerProbe),
        serviceRuntime: {
          packageRoot: host.servicePackageRoot,
          version: host.version,
        },
      });
    });

export const composeServer = composeServerWithLiveConnector(identity);

const networkReaders = {
  darwin: (limits: Limits['access']['networkDiscovery']) =>
    macNetworkAddressReaderLayer(limits),
  linux: (_limits: Limits['access']['networkDiscovery']) =>
    osNetworkAddressReaderLayer,
};

export const startServer = composeServer({
  githubReader: ghPullRequestReaderLayer,
  networkAddressReader: networkReaders[readNetworkPlatform()],
  routeListenerRunner: (target) => httpRouteListenerRunnerLayer(target),
  tunnelProbe: (options) => httpTunnelProbeLayer(options),
});
