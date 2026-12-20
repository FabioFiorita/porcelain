import type { ProjectUnavailableReason, ListableProject } from './project.ts';
import type { ListedWorktree, ListProjectWorktreesResult } from './worktree.ts';
export type CatalogObservation = ListableProject & {
  observedAt: string;
} & (
    | { available: true; unavailableReason?: never }
    | {
        available: false;
        unavailableReason?: ProjectUnavailableReason | undefined;
      }
  );

export type CatalogEntry = {
  worktree: ListedWorktree;
  observation: CatalogObservation;
};

export type CatalogProject = {
  observation: CatalogObservation;
  worktrees: ListedWorktree[];
};

export type CatalogSnapshot = { projects: CatalogProject[] };

export type RecordWorktreeCatalogInput = {
  projects: ListableProject[];
  listings: ListProjectWorktreesResult[];
};
