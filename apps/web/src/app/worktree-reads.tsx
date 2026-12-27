import { useAtomValue } from '@effect/atom-react';
import {
  useBranchBases,
  useBranchChanges,
  useReviewOverview,
  useSettledChanges,
} from '@/features/changes/index';
import { useComments } from '@/features/comments/index';
import { useReviewGitSettings } from '@/features/preferences/index';
import { worktreeAhead } from '@/features/projects/index';
import {
  useSettledOverview,
  useSettledWalkthrough,
  useWorktreeFirstDocument,
} from '@/features/walkthroughs/index';
import {
  usePrefetchReviewed,
  usePullRequestBase,
  useSettledReviewed,
} from '@/features/workspace/index';
import type { ConnectionContext } from '@/shared/workspace/connection';

export function WorktreeReads({
  projectId,
  worktreeId,
  context,
  base,
  branch = true,
}: {
  projectId: string;
  worktreeId: string;
  context: ConnectionContext;
  base?: string | undefined;
  branch?: boolean;
}) {
  const scope = { projectId, worktreeId };
  const { connection } = context;
  const pullBase = usePullRequestBase(scope, connection);
  useReviewOverview(scope, connection);
  usePrefetchReviewed(scope, context);
  useReviewGitSettings(connection);
  useWorktreeFirstDocument(scope, context);
  useSettledOverview(scope, context);
  useComments({ scope, context });
  useBranchChanges(branch ? scope : undefined, connection, base ?? pullBase);
  useBranchBases(scope, connection, branch);
  return null;
}

export function useSettledWorktree(
  scope: { projectId: string; worktreeId: string },
  context: ConnectionContext,
) {
  const walkthrough = useSettledWalkthrough(scope, context);
  const overview = useSettledOverview(scope, context);
  const changes = useSettledChanges(scope, context.connection);
  const reviewed = useSettledReviewed(scope, context);
  return walkthrough && overview && changes && reviewed;
}

export function WorktreeAhead() {
  const ahead = useAtomValue(worktreeAhead);
  return ahead ? <WorktreeReads {...ahead} /> : null;
}
