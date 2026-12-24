import { useAtom } from '@effect/atom-react';
import { keptMessage } from '@porcelain/client/git-actions';
import type { GitScope } from '@porcelain/client/git-actions/rules';
import type { ConnectionContext } from '@/shared/workspace/connection';

export function useKeptMessage(
  { worktreeId }: GitScope,
  action: 'commit' | 'amend' | 'stash-create',
  { connection: { environmentId } }: ConnectionContext,
) {
  return useAtom(keptMessage({ environmentId, worktreeId, action }));
}
