import {
  isUnsupportedWalkthroughEffortFailure,
  type SaveDefaultWalkthroughWriterRequest,
  type ChangeWriterProfile,
} from '@porcelain/contracts/walkthroughs';
import type {
  ReadInventoryResponse,
  RegisterProjectRequest,
  WalkthroughSettings,
} from '@porcelain/contracts/projects';
import { Context, Effect, Layer } from 'effect';
import { Atom } from 'effect/reactivity';
import type { RuntimeConnection } from '../../../shared/api/connection.ts';
import { porcelainClient } from '../../../shared/api/client.ts';
import { FileDrafts } from '../../files/store.ts';
import { ConnectionError } from '../../../shared/api/connection-error.ts';
import { InventoryState, inventoryRuntime } from '../store/inventory.ts';
import { refreshWalkthroughWriterCatalog } from '../queries/walkthrough-writer.ts';

function updateProject(
  inventory: ReadInventoryResponse,
  projectId: string,
  change: { name: string } | { walkthroughSettings: WalkthroughSettings },
) {
  return {
    ...inventory,
    projects: inventory.projects.map((project) =>
      project.id === projectId ? { ...project, ...change } : project,
    ),
  };
}

function makeProjectCommands(connection: RuntimeConnection) {
  return Effect.gen(function* () {
    const client = yield* porcelainClient(connection);
    const inventory = yield* InventoryState;
    const drafts = yield* FileDrafts;
    const recoverUnsupportedEffort = (error: unknown) =>
      isUnsupportedWalkthroughEffortFailure(error)
        ? refreshWalkthroughWriterCatalog(connection).pipe(Effect.ignore)
        : Effect.void;
    return {
      register: (input: RegisterProjectRequest) =>
        inventory.confirm(
          client.request((api) =>
            api.projects.registerProject({ payload: input }),
          ),
          (inventory, project) => ({
            ...inventory,
            projects: inventory.projects.some(
              (entry) => entry.id === project.id,
            )
              ? inventory.projects.map((entry) =>
                  entry.id === project.id ? project : entry,
                )
              : [...inventory.projects, project],
          }),
        ),
      changeProfile: (input: ChangeWriterProfile) =>
        client
          .request((api) =>
            api.walkthroughs.changeWriterProfile({ payload: input }),
          )
          .pipe(Effect.tap(() => refreshWalkthroughWriterCatalog(connection))),
      saveDefaultWriter: (writer: SaveDefaultWalkthroughWriterRequest) =>
        inventory
          .confirm(
            client.request((api) =>
              api.walkthroughs.saveDefaultWalkthroughWriter({
                payload: writer,
              }),
            ),
            (inventory) => inventory,
          )
          .pipe(Effect.tapError(recoverUnsupportedEffort)),
      saveWalkthroughSettings: (
        input: { projectId: string } & WalkthroughSettings,
      ) =>
        inventory
          .confirm(
            client.request((api) =>
              api.projects.saveWalkthroughSettings({
                params: { projectId: input.projectId },
                payload: { mode: input.mode, writer: input.writer },
              }),
            ),
            (inventory, walkthroughSettings) =>
              updateProject(inventory, input.projectId, {
                walkthroughSettings,
              }),
            (inventory) =>
              updateProject(inventory, input.projectId, {
                walkthroughSettings: { mode: input.mode, writer: input.writer },
              }),
          )
          .pipe(Effect.tapError(recoverUnsupportedEffort)),
      rename: (input: { projectId: string; name: string }) =>
        inventory.confirm(
          client.request((api) =>
            api.projects.renameProject({
              params: { projectId: input.projectId },
              payload: { name: input.name },
            }),
          ),
          (inventory, project) =>
            updateProject(inventory, input.projectId, { name: project.name }),
          (inventory) =>
            updateProject(inventory, input.projectId, { name: input.name }),
        ),
      remove: (projectId: string) =>
        inventory.confirm(
          Effect.gen(function* () {
            const prefix = `[${JSON.stringify(projectId)},`;
            for (const [key, draft] of drafts.entries(connection))
              if (key.startsWith(prefix) && !(yield* draft.save()))
                return yield* Effect.fail(
                  new ConnectionError({
                    message:
                      'Save or discard unsaved file drafts before removing this project.',
                  }),
                );
            return yield* client.request((api) =>
              api.projects.removeProject({ params: { projectId } }),
            );
          }),
          (inventory) => ({
            ...inventory,
            projects: inventory.projects.filter(
              (project) => project.id !== projectId,
            ),
          }),
        ),
    };
  });
}
class ProjectCommands extends Context.Service<
  ProjectCommands,
  Effect.Success<ReturnType<typeof makeProjectCommands>>
>()('@porcelain/client/ProjectCommands') {}
const projectCommandRuntime = Atom.family((connection: RuntimeConnection) =>
  connection.atoms((get) =>
    Layer.provideMerge(
      Layer.effect(ProjectCommands, makeProjectCommands(connection)),
      Layer.merge(get(inventoryRuntime(connection).layer), FileDrafts.layer),
    ),
  ),
);
export const registerProject = Atom.family((connection: RuntimeConnection) =>
  projectCommandRuntime(connection).fn(
    (path: string) =>
      ProjectCommands.use((commands) => commands.register({ path })),
    { concurrent: true },
  ),
);
export const reconnectProject = Atom.family((connection: RuntimeConnection) =>
  projectCommandRuntime(connection).fn(
    (input: { path: string; reconnectProjectId: string }) =>
      ProjectCommands.use((commands) => commands.register(input)),
    { concurrent: true },
  ),
);
export const renameProject = Atom.family((connection: RuntimeConnection) =>
  projectCommandRuntime(connection).fn(
    (input: { projectId: string; name: string }) =>
      ProjectCommands.use((commands) => commands.rename(input)),
    { concurrent: true },
  ),
);
export const removeProject = Atom.family((connection: RuntimeConnection) =>
  projectCommandRuntime(connection).fn(
    (projectId: string) =>
      ProjectCommands.use((commands) => commands.remove(projectId)),
    { concurrent: true },
  ),
);

export const refreshInventory = Atom.family((connection: RuntimeConnection) =>
  inventoryRuntime(connection).fn(
    (_input: void) => InventoryState.use((inventory) => inventory.refresh()),
    { concurrent: true },
  ),
);

export const refreshInventories = Atom.family(
  (connections: readonly RuntimeConnection[]) =>
    Atom.writable(
      (get) => {
        for (const connection of connections)
          get.mount(refreshInventory(connection));
      },
      (context, _input: void) => {
        for (const connection of connections)
          context.set(refreshInventory(connection), undefined);
      },
    ),
);

export const saveWalkthroughSettings = Atom.family(
  (connection: RuntimeConnection) =>
    projectCommandRuntime(connection).fn(
      (input: { projectId: string } & WalkthroughSettings) =>
        ProjectCommands.use((commands) =>
          commands.saveWalkthroughSettings(input),
        ),
      { concurrent: true },
    ),
);

export const changeWriterProfile = Atom.family(
  (connection: RuntimeConnection) =>
    projectCommandRuntime(connection).fn((input: ChangeWriterProfile) =>
      ProjectCommands.use((commands) => commands.changeProfile(input)),
    ),
);

export const saveDefaultWalkthroughWriter = Atom.family(
  (connection: RuntimeConnection) =>
    projectCommandRuntime(connection).fn(
      (writer: SaveDefaultWalkthroughWriterRequest) =>
        ProjectCommands.use((commands) => commands.saveDefaultWriter(writer)),
    ),
);
