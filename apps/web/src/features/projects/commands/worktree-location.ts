import { linkOptions } from '@tanstack/react-router';
import type { WorktreeTarget } from '../rules/worktree-target';

export function worktreeLocation(target: WorktreeTarget) {
  const params = { projectId: target.projectId, worktreeId: target.worktreeId };
  return target.remote === null
    ? linkOptions({ to: '/$projectId/$worktreeId', params })
    : linkOptions({
        to: '/remotes/$environmentId/$projectId/$worktreeId',
        params: { environmentId: target.remote, ...params },
      });
}
