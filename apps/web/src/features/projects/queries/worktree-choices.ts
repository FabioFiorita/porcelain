import { useAtomValue } from '@effect/atom-react';
import { useNavigate } from '@tanstack/react-router';
import { readWorktreeEntries } from '@porcelain/client/projects';
import { worktreeChoices } from '@porcelain/client/projects/rules';
import {
  useConnectedContext,
  useRemoteConnections,
} from '@/features/access/index';
import { desktopShell } from '@/shared/shell';
import { worktreeLocation } from '../commands/worktree-location';
import { useRecentWorktrees } from '../store';

export function useWorktreeChoices(query: string, current: string) {
  const { connection } = useConnectedContext();
  const remotes = useRemoteConnections();
  const recent = useRecentWorktrees();
  const navigate = useNavigate();
  const entries = useAtomValue(
    readWorktreeEntries([
      connection,
      ...(desktopShell ? remotes.map((entry) => entry.connection) : []),
    ]),
  );
  return worktreeChoices(entries, {
    query,
    current,
    recent: recent.map(({ worktreeId }) => worktreeId),
  }).map((entry) => ({
    ...entry,
    open: () =>
      void navigate(
        worktreeLocation({
          remote:
            entry.environmentId === connection.environmentId
              ? null
              : entry.environmentId,
          projectId: entry.projectId,
          worktreeId: entry.worktreeId,
        }),
      ),
  }));
}
