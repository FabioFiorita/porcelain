import { useAtomValue } from '@effect/atom-react';
import {
  useBranchBases,
  useBranchChanges,
  useReviewOverview,
} from '@/features/changes/index';
import { useComments } from '@/features/comments/index';
import { useReviewGitSettings } from '@/features/preferences/index';
import { worktreeAhead } from '@/features/projects/index';
import { useWorktreeFirstDocument } from '@/features/walkthroughs/index';
import {
  usePrefetchReviewed,
  usePullRequestBase,
} from '@/features/workspace/index';
import type { ConnectionContext } from '@/shared/workspace/connection';

export function WorktreeReads({
  projectId,
  worktreeId,
  context,
  base,
}: {
  projectId: string;
  worktreeId: string;
  context: ConnectionContext;
  base?: string | undefined;
}) {
  const scope = { projectId, worktreeId };
  const { connection } = context;
  const pullBase = usePullRequestBase(scope, connection);
  useReviewOverview(scope, connection);
  usePrefetchReviewed(scope, context);
  useReviewGitSettings(connection);
  useWorktreeFirstDocument(scope, context);
  useComments({ scope, context });
  useBranchChanges(scope, connection, base ?? pullBase);
  useBranchBases(scope, connection, true);
  return null;
}

export function WorktreeAhead() {
  const ahead = useAtomValue(worktreeAhead);
  return ahead ? <WorktreeReads {...ahead} /> : null;
}
