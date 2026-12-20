import type { Worktree } from '@porcelain/kernel/models';
import type {
  ProjectUnavailableReason,
  RegisteredProject,
  ListableProject,
} from './project.ts';

export type ListedWorktree = Worktree & {
  path: string;
  branch: string | undefined;
  headCommittedAt?: string;
  main: boolean;
  available: boolean;
  metadataIdentity: string;
  administrativeDirectory: string;
  commonDirectory: string;
  repositoryIdentity: string;
};

export type ProjectWorktrees = {
  projectId: string;
  worktrees: ListedWorktree[];
} & (
  | { available: true; unavailableReason?: never }
  | {
      available: false;
      unavailableReason?: ProjectUnavailableReason | undefined;
    }
);

export type ListKnownWorktreesInput = { projects: RegisteredProject[] };

export type ListKnownWorktreesResult = { listings: ProjectWorktrees[] };

export type ListProjectWorktreesInput = { project: ListableProject };

export type ListProjectWorktreesResult = ProjectWorktrees & {
  complete: boolean;
};

export type CheckWorktreeInput = {
  worktreeId: string;
  projectId?: string | undefined;
  requireAvailableProject: boolean;
};

export type CheckWorktreeOptions = { staleAfterMs: number };

export type CheckWorktreeResult =
  | { kind: 'found'; worktree: ListedWorktree }
  | { kind: 'stale' };

export type CheckRefreshedWorktreeResult = ListedWorktree;

export type WorktreeCheckAnswer =
  | CheckWorktreeResult
  | { kind: 'missing' }
  | { kind: 'unavailable' };

export type ConfirmWorktreeInput = { worktree: ListedWorktree };

export type CollectAbsentWorktreesResult = { collected: string[] };

export type CollectAbsentWorktreesOptions = { graceMs: number };

export type RecordedWorktreesResult = { worktrees: Worktree[] };

export type WorktreeListing =
  | {
      kind: 'listed';
      projectId: string;
      repositoryIdentity: string;
      worktrees: ListedWorktree[];
      unidentified: number;
    }
  | {
      kind: 'inconclusive';
      projectId: string;
      repositoryIdentity: string;
    }
  | {
      kind: 'unavailable';
      reason: Exclude<ProjectUnavailableReason, 'moved'>;
      projectId: string;
    };

export type WorktreePresence = {
  worktreeId: string;
  projectId: string;
  missingSince: string | undefined;
  preserved?: true;
};

export type SaveWorktreePresenceInput = { rows: WorktreePresence[] };

export type RemoveWorktreePresenceInput = { worktreeIds: string[] };

export type RecordWorktreePresenceInput = {
  worktrees: ListProjectWorktreesResult;
};

export type UpdateProjectAvailabilityInput = { worktrees: ProjectWorktrees };
