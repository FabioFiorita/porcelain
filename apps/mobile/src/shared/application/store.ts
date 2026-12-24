import { Effect, Layer, ManagedRuntime } from 'effect';
import { Atom } from 'effect/reactivity';
import {
  AccessPlatform,
  AccessStore,
  RemoteConnections,
  remoteConnectionsLayer,
  EnvironmentCommands,
  EnvironmentMutations,
  EnvironmentStorage,
} from '@porcelain/client/access';
import { FileDrafts } from '@porcelain/client/files';
import {
  ProjectSelectionCommands,
  ProjectSelectionStorage,
  ProjectSelectionStore,
  WorkspaceSelectionCleanup,
  WorktreeSnapshots,
  WorktreeSnapshotStorage,
  workspaceSelectionCleanupLayer,
} from '@porcelain/client/projects';
import {
  PreferenceStorage,
  PreferencesStore,
} from '@porcelain/client/preferences';
import { remoteConnectionFactoryLayer } from '../adapters/connection-factory';
import { accessPlatform } from '../adapters/access-platform';
import { environmentStorage } from '../adapters/environment-storage';
import { projectSelectionStorage } from '../adapters/selection-storage';
import { preferenceStorage } from '../adapters/preference-storage';
import { deviceUnsentStorage } from '../adapters/unsent-storage';
import { worktreeSnapshotStorage } from '../adapters/worktree-snapshot-storage';

const memoMap = Layer.makeMemoMapUnsafe();
const platform = Layer.succeed(AccessPlatform, accessPlatform);

const stores = Layer.mergeAll(
  AccessStore.layer,
  ProjectSelectionStore.layer,
  PreferencesStore.layer,
  EnvironmentMutations.layer,
).pipe(
  Layer.provide(
    Layer.mergeAll(
      Layer.succeed(EnvironmentStorage, environmentStorage),
      Layer.succeed(ProjectSelectionStorage, projectSelectionStorage),
      Layer.succeed(PreferenceStorage, preferenceStorage),
    ),
  ),
);
const snapshots = WorktreeSnapshots.layer.pipe(
  Layer.provide(stores),
  Layer.provide(
    Layer.succeed(WorktreeSnapshotStorage, worktreeSnapshotStorage),
  ),
);
const cleanup = Layer.effect(
  WorkspaceSelectionCleanup,
  Effect.map(WorkspaceSelectionCleanup, (workspace) => ({
    forgetEnvironment: (environmentId) =>
      workspace
        .forgetEnvironment(environmentId)
        .pipe(
          Effect.ensuring(
            Effect.sync(() => deviceUnsentStorage.remove(environmentId)),
          ),
        ),
  })),
).pipe(
  Layer.provide(workspaceSelectionCleanupLayer),
  Layer.provide(Layer.merge(stores, snapshots)),
);
const services = Layer.mergeAll(
  stores,
  snapshots,
  cleanup,
  platform,
  remoteConnectionFactoryLayer(memoMap).pipe(Layer.provide(platform)),
  FileDrafts.layer,
);
const application = remoteConnectionsLayer.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      EnvironmentCommands.layer,
      ProjectSelectionCommands.layer,
      RemoteConnections.layer,
    ).pipe(Layer.provideMerge(services)),
  ),
);
const applicationRuntime = ManagedRuntime.make(application, { memoMap });
export const clientRuntime = Atom.context({
  memoMap: applicationRuntime.memoMap,
})(application);
export const remoteConnectionState =
  applicationRuntime.runSync(RemoteConnections).state;
export const accessState = applicationRuntime.runSync(AccessStore).state;
export const selectionState = applicationRuntime.runSync(
  ProjectSelectionStore,
).state;
export const preferencesState =
  applicationRuntime.runSync(PreferencesStore).state;
export const pendingSelections = applicationRuntime.runSync(
  ProjectSelectionCommands,
).pending;

export const shellStartup = clientRuntime.atom(
  Effect.gen(function* () {
    const environments = yield* EnvironmentCommands;
    const selection = yield* ProjectSelectionCommands;
    yield* Effect.all(
      [environments.read(), selection.execute({ kind: 'read' })],
      { concurrency: 'unbounded' },
    );
  }),
);

export const interruptCommandOnUnmount = Atom.family(
  (command: Atom.Writable<unknown, typeof Atom.Interrupt>) =>
    Atom.make((get) => {
      get.mount(command);
      const registry = get.registry;
      get.addFinalizer(() => {
        if (registry.getNodes().has(command))
          registry.set(command, Atom.Interrupt);
      });
    }),
);
