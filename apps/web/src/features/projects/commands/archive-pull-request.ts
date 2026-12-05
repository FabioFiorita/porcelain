import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { useNavigate } from '@tanstack/react-router';
import {
  archivePullRequest,
  pullRequestArchive,
  refreshInventory,
} from '@porcelain/client/projects';
import type { Connection as RuntimeConnection } from '@/shared/workspace/connection';
import type { ArchivePullRequestRequest } from '@porcelain/contracts/projects';

export function useArchivePullRequest(
  connection: RuntimeConnection,
  projectId: string,
  number: number,
  onArchived?: () => void,
) {
  const target = { connection, projectId, number };
  const run = useAtomSet(archivePullRequest(target), { mode: 'promise' });
  const refresh = useAtomSet(refreshInventory(connection), {
    mode: 'promise',
  });
  const navigate = useNavigate();
  return {
    archive: useAtomValue(pullRequestArchive(target)),
    submit: async (payload: ArchivePullRequestRequest) => {
      let answer;
      try {
        answer = await run(payload);
        if (answer.archived) {
          await refresh();
          await navigate({ to: '/', replace: true });
        }
      } catch {
        return undefined;
      }
      if (answer.archived && onArchived) onArchived();
      return answer;
    },
  };
}
