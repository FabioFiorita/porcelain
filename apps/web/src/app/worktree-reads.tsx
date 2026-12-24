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
  useComments({ scope, context });
  useBranchChanges(branch ? scope : undefined, connection, base ?? pullBase);
  useBranchBases(scope, connection, branch);
  return null;
}

export function SettledWorktree({
  projectId,
  worktreeId,
  context,
}: {
  projectId: string;
  worktreeId: string;
  context: ConnectionContext;
}) {
  const scope = { projectId, worktreeId };
  useSettledWalkthrough(scope, context);
  useSettledChanges(scope, context.connection);
  useSettledReviewed(scope, context);
  return null;
}

export function WorktreeAhead() {
  const ahead = useAtomValue(worktreeAhead);
  return ahead ? <WorktreeReads {...ahead} /> : null;
}
