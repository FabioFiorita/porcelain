import { type Effect, Context } from 'effect';
import type {
  FilePreference,
  FilePreferenceKey,
  ProjectFilePreference,
  SetFilePreferenceOptions as SetFilePreferenceOptionsShape,
} from '../models/file-preference.ts';
import type { ProjectKey } from '../models/project.ts';

export interface FilePreferenceStore {
  list(input: ProjectKey): Effect.Effect<FilePreference[]>;
  find(input: FilePreferenceKey): Effect.Effect<FilePreference | undefined>;
  count(input: ProjectKey): Effect.Effect<number>;
  save(input: ProjectFilePreference): Effect.Effect<void>;
  remove(input: FilePreferenceKey): Effect.Effect<void>;
}

export const FilePreferenceStore = Context.Service<
  '@porcelain/projects/FilePreferenceStore',
  FilePreferenceStore
>('@porcelain/projects/FilePreferenceStore');

export const SetFilePreferenceOptions = Context.Service<
  '@porcelain/projects/SetFilePreferenceOptions',
  SetFilePreferenceOptionsShape
>('@porcelain/projects/SetFilePreferenceOptions');
