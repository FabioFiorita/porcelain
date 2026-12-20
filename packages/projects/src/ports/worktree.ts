import { Context, type Effect } from 'effect';
import type { WorktreeAccessReader } from '@porcelain/kernel/ports';
import type {
  ListedWorktree,
  WorktreeListing,
  RemoveWorktreePresenceInput,
  SaveWorktreePresenceInput,
  WorktreePresence,
  CheckWorktreeOptions as CheckWorktreeOptionsShape,
  CollectAbsentWorktreesOptions as CollectAbsentWorktreesOptionsShape,
} from '../models/worktree.ts';
import type { ListableProject, ProjectKey } from '../models/project.ts';
import type { WorktreeKey } from '@porcelain/kernel/models';
import type {
  CatalogEntry,
  CatalogObservation,
  CatalogSnapshot,
} from '../models/worktree-catalog.ts';

export type ListedWorktreeAccessReader = WorktreeAccessReader<ListedWorktree>;

export const ListedWorktreeAccessReader = Context.Service<
  '@porcelain/projects/ListedWorktreeAccessReader',
  ListedWorktreeAccessReader
>('@porcelain/projects/ListedWorktreeAccessReader');

export interface WorktreeListingReader {
  list(input: ListableProject): Effect.Effect<WorktreeListing>;
}

export const WorktreeListingReader = Context.Service<
  '@porcelain/projects/WorktreeListingReader',
  WorktreeListingReader
>('@porcelain/projects/WorktreeListingReader');

export interface WorktreePresenceStore {
  list(): Effect.Effect<WorktreePresence[]>;
  read(input: ProjectKey): Effect.Effect<WorktreePresence[]>;
  save(input: SaveWorktreePresenceInput): Effect.Effect<void>;
  remove(input: RemoveWorktreePresenceInput): Effect.Effect<void>;
}

export const WorktreePresenceStore = Context.Service<
  '@porcelain/projects/WorktreePresenceStore',
  WorktreePresenceStore
>('@porcelain/projects/WorktreePresenceStore');

export const CheckWorktreeOptions = Context.Service<
  '@porcelain/projects/CheckWorktreeOptions',
  CheckWorktreeOptionsShape
>('@porcelain/projects/CheckWorktreeOptions');

export const CollectAbsentWorktreesOptions = Context.Service<
  '@porcelain/projects/CollectAbsentWorktreesOptions',
  CollectAbsentWorktreesOptionsShape
>('@porcelain/projects/CollectAbsentWorktreesOptions');

export interface WorktreeCatalogStore {
  find(input: WorktreeKey): CatalogEntry | undefined;
  lastSeen(input: ProjectKey): ListedWorktree[];
  listObservations(): CatalogObservation[];
  save(input: CatalogSnapshot): void;
}

export const WorktreeCatalogStore = Context.Service<
  '@porcelain/projects/WorktreeCatalogStore',
  WorktreeCatalogStore
>('@porcelain/projects/WorktreeCatalogStore');
