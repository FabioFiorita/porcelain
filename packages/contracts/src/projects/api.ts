import { UnsupportedWalkthroughEffortError } from '@porcelain/walkthroughs/errors';
import { WorktreeCleanupRefusedError } from '@porcelain/git-actions/errors';
import { worktreeParamsSchema } from '../shared/worktree-params.ts';
import { worktreeFailures } from '../shared/worktree-failures.ts';
import {
  deleteWorktreeRequestSchema,
  deleteWorktreeResponseSchema,
} from './worktree-cleanup.ts';
import { RepositoryUnavailableError } from '@porcelain/kernel/errors';
import { environmentUnavailable } from '../shared/environment-failure.ts';
import { PairedRequest } from '../shared/http-caller.ts';
import { porcelainApi } from '../shared/http-api.ts';
import { HttpApiEndpoint, HttpApiGroup } from 'effect/http-api';
import {
  FilePreferenceLimitError,
  FolderNotFoundError,
  FolderNotReadableError,
  OpenTargetNotFoundError,
  ProjectNotFoundError,
  ProjectReconnectionRefusedError,
  RepositoryInspectionFailedError,
  UnsupportedFolderNameError,
} from '@porcelain/projects/errors';
import { httpFailure } from '../shared/http-failure.ts';
import {
  listFilePreferencesResponseSchema,
  setFilePreferenceRequestSchema,
  setFilePreferenceResponseSchema,
} from './file-preferences.ts';
import {
  browseProjectFoldersQuerySchema,
  browseProjectFoldersResponseSchema,
  listFilePreferencesParamsSchema,
  readInventoryResponseSchema,
  registerProjectRequestSchema,
  registerProjectResponseSchema,
  removeProjectParamsSchema,
  removeProjectResponseSchema,
  walkthroughSettingsSchema,
  renameProjectParamsSchema,
  renameProjectRequestSchema,
  renameProjectResponseSchema,
  setFilePreferenceParamsSchema,
} from './inventory.ts';
import {
  openTargetQuerySchema,
  openTargetResponseSchema,
} from './open-target.ts';

const projectNotFound = httpFailure(ProjectNotFoundError, 'NotFound');
const resolveOpenTarget = (path: '/api/open-target' | '/open-target') =>
  HttpApiEndpoint.get('resolveOpenTarget', path, {
    disableCodecs: true,
    query: openTargetQuerySchema.fields,
    success: openTargetResponseSchema,
    error: httpFailure(OpenTargetNotFoundError, 'NotFound', {
      message: { fromError: true },
    }),
  });
export class ProjectsApi extends porcelainApi.add(
  HttpApiGroup.make('projects')
    .add(
      HttpApiEndpoint.post(
        'deleteWorktree',
        '/api/worktrees/:worktreeId/delete',
        {
          disableCodecs: true,
          params: worktreeParamsSchema,
          payload: deleteWorktreeRequestSchema,
          success: deleteWorktreeResponseSchema,
          error: [
            ...worktreeFailures,
            httpFailure(WorktreeCleanupRefusedError, 'Conflict', {
              message: { fromError: true },
            }),
          ],
        },
      ),
      HttpApiEndpoint.get('browseProjectFolders', '/api/projects/folders', {
        disableCodecs: true,
        query: browseProjectFoldersQuerySchema.fields,
        success: browseProjectFoldersResponseSchema,
        error: [
          httpFailure(FolderNotFoundError, 'NotFound'),
          httpFailure(FolderNotReadableError, 'UnprocessableEntity'),
          httpFailure(UnsupportedFolderNameError, 'UnprocessableEntity'),
        ],
      }),
      HttpApiEndpoint.get('readInventory', '/api/inventory', {
        disableCodecs: true,
        success: readInventoryResponseSchema,
        error: environmentUnavailable,
      }),
      resolveOpenTarget('/api/open-target'),
      HttpApiEndpoint.post('refreshInventory', '/api/inventory/refresh', {
        disableCodecs: true,
        success: readInventoryResponseSchema,
        error: environmentUnavailable,
      }),
      HttpApiEndpoint.get(
        'listFilePreferences',
        '/api/projects/:projectId/file-preferences',
        {
          disableCodecs: true,
          params: listFilePreferencesParamsSchema,
          success: listFilePreferencesResponseSchema,
          error: projectNotFound,
        },
      ),
      HttpApiEndpoint.post('registerProject', '/api/projects', {
        disableCodecs: true,
        payload: registerProjectRequestSchema,
        success: registerProjectResponseSchema,
        error: [
          projectNotFound,
          httpFailure(ProjectReconnectionRefusedError, 'Conflict', {
            message: { fromError: true },
          }),
          httpFailure(RepositoryInspectionFailedError, 'UnprocessableEntity', {
            message: { fromError: true },
          }),
          httpFailure(RepositoryUnavailableError, 'UnprocessableEntity', {
            message: 'Repository could not be inspected',
          }),
        ],
      }),
      HttpApiEndpoint.delete('removeProject', '/api/projects/:projectId', {
        disableCodecs: true,
        params: removeProjectParamsSchema,
        success: removeProjectResponseSchema,
        error: projectNotFound,
      }),
      HttpApiEndpoint.put(
        'saveWalkthroughSettings',
        '/api/projects/:projectId/walkthrough-settings',
        {
          disableCodecs: true,
          params: renameProjectParamsSchema,
          payload: walkthroughSettingsSchema,
          success: walkthroughSettingsSchema,
          error: [
            projectNotFound,
            httpFailure(
              UnsupportedWalkthroughEffortError,
              'UnprocessableEntity',
              { message: { fromError: true } },
            ),
          ],
        },
      ),
      HttpApiEndpoint.patch('renameProject', '/api/projects/:projectId', {
        disableCodecs: true,
        params: renameProjectParamsSchema,
        payload: renameProjectRequestSchema,
        success: renameProjectResponseSchema,
        error: projectNotFound,
      }),
      HttpApiEndpoint.put(
        'setFilePreference',
        '/api/projects/:projectId/file-preferences',
        {
          disableCodecs: true,
          params: setFilePreferenceParamsSchema,
          payload: setFilePreferenceRequestSchema,
          success: setFilePreferenceResponseSchema,
          error: [
            projectNotFound,
            httpFailure(FilePreferenceLimitError, 'Conflict', {
              message: 'File preference limit reached',
            }),
          ],
        },
      ),
    )
    .middleware(PairedRequest),
) {}

export class OwnerProjectsApi extends porcelainApi.add(
  HttpApiGroup.make('ownerProjects')
    .add(resolveOpenTarget('/open-target'))
    .middleware(PairedRequest),
) {}
