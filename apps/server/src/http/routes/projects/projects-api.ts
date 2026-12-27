import { SaveWalkthroughSettingsUseCase } from '../../../use-cases/projects/save-walkthrough-settings.ts';
import { DeleteWorktreeUseCase } from '../../../use-cases/projects/delete-worktree.ts';
import { requestBody } from '../../hooks/request-body.ts';
import { handlerAudit } from '../../diagnostics.ts';
import { OwnerProjectsApi, ProjectsApi } from '@porcelain/contracts/projects';
import { Effect, Layer } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { BrowseProjectFoldersUseCase } from '../../../use-cases/projects/browse-project-folders.ts';
import { ListFilePreferencesUseCase } from '../../../use-cases/projects/list-file-preferences.ts';
import { RefreshInventoryUseCase } from '../../../use-cases/projects/refresh-inventory.ts';
import { ReadInventoryUseCase } from '../../../use-cases/projects/read-inventory.ts';
import { RegisterProjectUseCase } from '../../../use-cases/projects/register-project.ts';
import { RemoveProjectUseCase } from '../../../use-cases/projects/remove-project.ts';
import { RenameProjectUseCase } from '../../../use-cases/projects/rename-project.ts';
import { SetFilePreferenceUseCase } from '../../../use-cases/projects/set-file-preference.ts';
import { ResolveOpenTargetUseCase } from '../../../use-cases/projects/resolve-open-target.ts';

const handlers = HttpApiBuilder.group(
  ProjectsApi,
  'projects',
  Effect.fnUntraced(function* (handlers) {
    const deleteWorktree = yield* DeleteWorktreeUseCase;
    const browseProjectFolders = yield* BrowseProjectFoldersUseCase;
    const listFilePreferences = yield* ListFilePreferencesUseCase;
    const readInventory = yield* ReadInventoryUseCase;
    const resolveOpenTarget = yield* ResolveOpenTargetUseCase;
    const refreshInventory = yield* RefreshInventoryUseCase;
    const registerProject = yield* RegisterProjectUseCase;
    const removeProject = yield* RemoveProjectUseCase;
    const saveWalkthroughSettings = yield* SaveWalkthroughSettingsUseCase;
    const renameProject = yield* RenameProjectUseCase;
    const setFilePreference = yield* SetFilePreferenceUseCase;
    return handlers
      .handle('deleteWorktree', ({ params, payload }) =>
        deleteWorktree.execute({ ...params, ...payload }),
      )
      .handle('browseProjectFolders', ({ query }) =>
        browseProjectFolders.execute(query),
      )
      .handle('listFilePreferences', ({ params }) =>
        listFilePreferences.execute(params),
      )
      .handle('readInventory', () => readInventory.execute())
      .handle('resolveOpenTarget', ({ query }) =>
        resolveOpenTarget.execute(query),
      )
      .handle('refreshInventory', () => refreshInventory.execute())
      .handle('registerProject', ({ payload }) =>
        registerProject.execute(payload),
      )
      .handle('removeProject', ({ params }) => removeProject.execute(params))
      .handle('saveWalkthroughSettings', ({ params, payload }) =>
        saveWalkthroughSettings.execute({ ...params, ...payload }),
      )
      .handle('renameProject', ({ params, payload }) =>
        renameProject.execute({ ...params, ...payload }),
      )
      .handle('setFilePreference', ({ params, payload }) =>
        setFilePreference.execute({ ...params, ...payload }),
      );
  }),
);

export const projectsRoutes = HttpApiBuilder.layer(ProjectsApi).pipe(
  Layer.provide(handlers),
  Layer.provide(handlerAudit.layer),
  Layer.provide(requestBody.layer),
);

const ownerHandlers = HttpApiBuilder.group(
  OwnerProjectsApi,
  'ownerProjects',
  Effect.fnUntraced(function* (handlers) {
    const resolveOpenTarget = yield* ResolveOpenTargetUseCase;
    return handlers.handle('resolveOpenTarget', ({ query }) =>
      resolveOpenTarget.execute(query),
    );
  }),
);

export const ownerProjectsRoutes = HttpApiBuilder.layer(OwnerProjectsApi).pipe(
  Layer.provide(ownerHandlers),
  Layer.provide(handlerAudit.layer),
);
