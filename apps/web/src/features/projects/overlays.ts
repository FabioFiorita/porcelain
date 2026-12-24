import { createAlertDialogController } from '@/components/ui/alert-dialog';
import { createDialogController } from '@/components/ui/dialog';
import type { NavigatorEntry } from '@porcelain/client/projects/rules';
import type { ConnectionContext } from '@/shared/workspace/connection';
import type {
  ArchivePullRequestRequest,
  MergePullRequestRequest,
  PullRequestMergeMethod,
} from '@porcelain/contracts/projects';
import type { ReadInventoryResponse } from '@porcelain/contracts/projects';

type Project = ReadInventoryResponse['projects'][number];
export type ProjectTarget = { project: Project; remote: string | null };

export const openProjectDialog = createDialogController<{
  remote: string | null;
  project?: Project;
  path?: string;
}>();
export const walkthroughSettingsDialog = createDialogController<
  ProjectTarget & { added?: true }
>();
export const renameProjectDialog = createDialogController<ProjectTarget>();
export const reviewPullRequestDialog = createDialogController<
  ProjectTarget & { requestId: string }
>();
export const removeProjectDialog = createAlertDialogController<ProjectTarget>();

export const archivePullRequestDialog = createAlertDialogController<{
  context: ConnectionContext;
  projectId: string;
  number: number;
  options: ArchivePullRequestRequest['cleanup'];
  requestId: string;
}>();

export const mergePullRequestDialog = createAlertDialogController<{
  context: ConnectionContext;
  projectId: string;
  number: number;
  confirmed: MergePullRequestRequest['confirmed'];
  headBranch: string;
  baseBranch: string;
  methods: readonly PullRequestMergeMethod[];
  requestId: string;
}>();

export const deleteWorktreeDialog = createAlertDialogController<{
  context: ConnectionContext;
  entry: NavigatorEntry;
  worktreeId: string;
  requestId: string;
}>();

export const switchWorktreeBranchDialog = createDialogController<{
  context: ConnectionContext;
  entry: NavigatorEntry;
  worktreeId: string;
  requestId: string;
}>();
