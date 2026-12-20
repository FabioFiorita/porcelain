import { type Effect, Context } from 'effect';
import type {
  Inventory,
  ProjectKey,
  RegisteredProject,
  ProjectRepository,
  RepositoryLocation,
} from '../models/project.ts';
import type { RepositoryInspectionFailedError } from '../errors/repository-inspection-failed-error.ts';

export interface InventoryStore {
  read(): Effect.Effect<Inventory>;
  find(input: ProjectKey): Effect.Effect<RegisteredProject | undefined>;
  save(input: RegisteredProject): Effect.Effect<void>;
  remove(input: ProjectKey): Effect.Effect<void>;
}

export const InventoryStore = Context.Service<
  '@porcelain/projects/InventoryStore',
  InventoryStore
>('@porcelain/projects/InventoryStore');

export interface ProjectRepositoryReader {
  find(
    input: RepositoryLocation,
  ): Effect.Effect<
    ProjectRepository | undefined,
    RepositoryInspectionFailedError
  >;
  readOriginUrl(input: RepositoryLocation): Effect.Effect<string | undefined>;
}

export const ProjectRepositoryReader = Context.Service<
  '@porcelain/projects/ProjectRepositoryReader',
  ProjectRepositoryReader
>('@porcelain/projects/ProjectRepositoryReader');
