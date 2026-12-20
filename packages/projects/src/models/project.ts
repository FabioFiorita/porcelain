import { Schema } from 'effect';

export type RegisteredProject = {
  id: string;
  name: string;
  namedByOwner: boolean;
  commonDirectory: string;
  repositoryIdentity: string;
  available: boolean;
  position: number;
};

export type ProjectName = Pick<RegisteredProject, 'id' | 'name'>;

export type ListableProject = Pick<
  RegisteredProject,
  'id' | 'commonDirectory' | 'repositoryIdentity'
>;

export type ProjectKey = { projectId: string };

export type Inventory = {
  projects: RegisteredProject[];
};

export const projectUnavailableReasonSchema = Schema.Literals([
  'moved',
  'missing',
  'permission',
  'git-failed',
]);
export type ProjectUnavailableReason =
  typeof projectUnavailableReasonSchema.Type;

export type FindProjectInput = ProjectKey;

export type FindProjectResult =
  | { kind: 'found'; project: RegisteredProject }
  | { kind: 'missing' };

export type CheckProjectResult = RegisteredProject;

export type ForgetProjectRecordsInput = ProjectKey;

export type ListRegisteredProjectsResult = Inventory;

export type ProjectRepository = {
  commonDirectory: string;
  repositoryIdentity: string;
  worktrees: {
    path: string;
    main: boolean;
    available: boolean;
  }[];
};

export type RepositoryLocation = { path: string };

export type RegisterProjectInput = {
  repository: ProjectRepository;
  reconnectProjectId?: string;
  originUrl: string | undefined;
};

export type RegisterProjectResult = {
  project: RegisteredProject;
  changed: boolean;
};

export type RemoveProjectInput = { projectId: string };

export type RemoveProjectResult = { deleted: boolean };

export type RenameProjectInput = { projectId: string; name: string };

export type RenameProjectResult = { project: ProjectName; changed: boolean };

type WorktreeReport = {
  id: string;
  path: string;
  main: boolean;
  branch: string | undefined;
  headCommittedAt?: string;
  available: boolean;
};

export type ProjectReport = {
  id: string;
  name: string;
  worktrees: WorktreeReport[];
} & (
  | { available: true; unavailableReason?: never }
  | { available: false; unavailableReason?: ProjectUnavailableReason }
);

export type InventoryReport = {
  environmentId: string;
  projects: ProjectReport[];
};

export type InspectProjectRepositoryInput = { path: string };

export type InspectProjectRepositoryResult = ProjectRepository;

export type ReadRepositoryOriginInput = { path: string };

export type ReadRepositoryOriginResult = { originUrl: string | undefined };
