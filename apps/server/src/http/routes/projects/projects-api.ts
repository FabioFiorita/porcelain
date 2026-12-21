import type { SaveWalkthroughSettingsUseCase } from '../../../use-cases/projects/save-walkthrough-settings.ts';
import type { DeleteWorktreeUseCase } from '../../../use-cases/projects/delete-worktree.ts';
import { requestBody } from '../../hooks/request-body.ts';
import { handlerAudit } from '../../diagnostics.ts';
import { OwnerProjectsApi, ProjectsApi } from '@porcelain/contracts/projects';
import type { Context } from 'effect';
import { Layer } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { type BrowseProjectFoldersUseCase } from '../../../use-cases/projects/browse-project-folders.ts';
import { type ListFilePreferencesUseCase } from '../../../use-cases/projects/list-file-preferences.ts';
import { type RefreshInventoryUseCase } from '../../../use-cases/projects/refresh-inventory.ts';
import { type ReadInventoryUseCase } from '../../../use-cases/projects/read-inventory.ts';
import { type RegisterProjectUseCase } from '../../../use-cases/projects/register-project.ts';
import { type RemoveProjectUseCase } from '../../../use-cases/projects/remove-project.ts';
import { type RenameProjectUseCase } from '../../../use-cases/projects/rename-project.ts';
import { type SetFilePreferenceUseCase } from '../../../use-cases/projects/set-file-preference.ts';
import { type ResolveOpenTargetUseCase } from '../../../use-cases/projects/resolve-open-target.ts';

type ProjectsUseCases = {
  saveWalkthroughSettings: Context.Service.Shape<
    typeof SaveWalkthroughSettingsUseCase
  >;
  deleteWorktree: Context.Service.Shape<typeof DeleteWorktreeUseCase>;
  browseProjectFolders: Context.Service.Shape<
    typeof BrowseProjectFoldersUseCase
  >;
  listFilePreferences: Context.Service.Shape<typeof ListFilePreferencesUseCase>;
  readInventory: Context.Service.Shape<typeof ReadInventoryUseCase>;
  refreshInventory: Context.Service.Shape<typeof RefreshInventoryUseCase>;
  registerProject: Context.Service.Shape<typeof RegisterProjectUseCase>;
  removeProject: Context.Service.Shape<typeof RemoveProjectUseCase>;
  renameProject: Context.Service.Shape<typeof RenameProjectUseCase>;
  setFilePreference: Context.Service.Shape<typeof SetFilePreferenceUseCase>;
  resolveOpenTarget: Context.Service.Shape<typeof ResolveOpenTargetUseCase>;
};

export function projectsRoutes(useCases: ProjectsUseCases) {
  const handlers = HttpApiBuilder.group(ProjectsApi, 'projects', (handlers) =>
    handlers
      .handle('deleteWorktree', ({ params, payload }) =>
        useCases.deleteWorktree.execute({ ...params, ...payload }),
      )
      .handle('browseProjectFolders', ({ query }) =>
        useCases.browseProjectFolders.execute(query),
      )
      .handle('listFilePreferences', ({ params }) =>
        useCases.listFilePreferences.execute(params),
      )
      .handle('readInventory', () => useCases.readInventory.execute())
      .handle('resolveOpenTarget', ({ query }) =>
        useCases.resolveOpenTarget.execute(query),
      )
      .handle('refreshInventory', () => useCases.refreshInventory.execute())
      .handle('registerProject', ({ payload }) =>
        useCases.registerProject.execute(payload),
      )
      .handle('removeProject', ({ params }) =>
        useCases.removeProject.execute(params),
      )
      .handle('saveWalkthroughSettings', ({ params, payload }) =>
        useCases.saveWalkthroughSettings.execute({ ...params, ...payload }),
      )
      .handle('renameProject', ({ params, payload }) =>
        useCases.renameProject.execute({ ...params, ...payload }),
      )
      .handle('setFilePreference', ({ params, payload }) =>
        useCases.setFilePreference.execute({ ...params, ...payload }),
      ),
  );
  return HttpApiBuilder.layer(ProjectsApi).pipe(
    Layer.provide(handlers),
    Layer.provide(handlerAudit.layer),
    Layer.provide(requestBody.layer),
  );
}

export function ownerProjectsRoutes(
  useCases: Pick<ProjectsUseCases, 'resolveOpenTarget'>,
) {
  const handlers = HttpApiBuilder.group(
    OwnerProjectsApi,
    'ownerProjects',
    (handlers) =>
      handlers.handle('resolveOpenTarget', ({ query }) =>
        useCases.resolveOpenTarget.execute(query),
      ),
  );
  return HttpApiBuilder.layer(OwnerProjectsApi).pipe(
    Layer.provide(handlers),
    Layer.provide(handlerAudit.layer),
  );
}
