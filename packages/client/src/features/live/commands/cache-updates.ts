import type { LiveNotice } from '@porcelain/contracts/access';
import type { RunGitActionResponse } from '@porcelain/contracts/git-actions';
import {
  fileSurfaces,
  gitSurfaces,
  queryKeys,
} from '../../../shared/api/query-keys.ts';
import type { ActiveRead } from '../../../shared/api/read-subscriptions.ts';
import { changesRead } from '../rules/changed-paths.ts';
import { noticeSurfaces, receiptSurfaces } from '../rules/live-surfaces.ts';

const BRANCH_SURFACES = ['branch', 'branch-bases', 'history'];

function noticeReadSurfaces(notice: LiveNotice) {
  if (
    notice.type === 'ready' ||
    notice.type === 'subscribed' ||
    notice.type === 'walkthrough-ready' ||
    notice.type === 'git-action'
  )
    return undefined;
  if (notice.type === 'inventory') return undefined;
  if (notice.type === 'project') return undefined;
  const surfaces = new Set(noticeSurfaces(notice)?.surfaces);
  if (notice.change === 'files')
    for (const surface of fileSurfaces) surfaces.add(surface);
  if (notice.change === 'git')
    for (const surface of [...gitSurfaces, ...BRANCH_SURFACES])
      surfaces.add(surface);
  return { scope: notice, surfaces };
}

const PATH_SURFACES: ReadonlySet<string> = new Set([
  'text',
  'asset',
  'directory',
]);

export function noticeReadKeys(
  environmentId: string,
  notice: LiveNotice,
  reads: Iterable<ActiveRead> = [],
) {
  const read = noticeReadSurfaces(notice);
  if (!read) return [];
  const { scope, surfaces } = read;
  const paths = notice.type === 'worktree' ? notice.paths : undefined;
  if (!paths)
    return [...surfaces].map((surface) =>
      queryKeys.reviewSurface(environmentId, scope, [surface]),
    );
  return [
    ...[...surfaces]
      .filter((surface) => !PATH_SURFACES.has(surface))
      .map((surface) =>
        queryKeys.reviewSurface(environmentId, scope, [surface]),
      ),
    ...[...reads]
      .filter(
        (entry) =>
          entry.worktreeId === scope.worktreeId &&
          surfaces.has(entry.surface) &&
          PATH_SURFACES.has(entry.surface) &&
          changesRead(entry, paths),
      )
      .map((entry) =>
        queryKeys.reviewSurface(environmentId, scope, [
          entry.surface,
          ...entry.paths,
        ]),
      ),
  ];
}

function receiptReadSurfaces(
  receipt: Pick<
    RunGitActionResponse,
    'projectId' | 'worktreeId' | 'action' | 'state'
  >,
) {
  if (
    receipt.state === 'running' ||
    receipt.state === 'rejected' ||
    receipt.state === 'no-change'
  )
    return undefined;
  return new Set([
    ...(receipt.action === 'fetch' || receipt.action === 'push'
      ? ['git-status', 'changes']
      : [...gitSurfaces, ...fileSurfaces]),
    ...BRANCH_SURFACES,
    ...(receiptSurfaces(receipt)?.surfaces ?? []),
  ]);
}

export function receiptReadKeys(
  environmentId: string,
  receipt: Pick<
    RunGitActionResponse,
    'projectId' | 'worktreeId' | 'action' | 'state'
  >,
) {
  const surfaces = receiptReadSurfaces(receipt);
  return surfaces
    ? [...surfaces].map((surface) =>
        queryKeys.reviewSurface(environmentId, receipt, [surface]),
      )
    : [];
}
