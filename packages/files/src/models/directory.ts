import type { ListFailure } from './file.ts';

export type EntryKind =
  | 'file'
  | 'directory'
  | 'symlink'
  | 'submodule'
  | 'other';

export type DirectoryEntry = {
  name: string;
  kind: EntryKind;
  ignored?: boolean | undefined;
  target?: string | undefined;
};

export type DirectoryReadInput = {
  worktreeId: string;
  path: string;
  limit: number;
};

export type DirectoryRead =
  | { kind: 'listed'; entries: DirectoryEntry[]; omitted: number }
  | { kind: 'failed'; failure: ListFailure };

export type ListDirectoryInput = {
  worktreeId: string;
  path: string;
};

export type ListDirectoryResult = {
  worktreeId: string;
  path: string;
  entries: DirectoryEntry[];
  omitted?: number;
};

export type ListDirectoryOptions = {
  maxEntries: number;
  maxResponseBytes: number;
};

export type IgnoredEntriesReadInput = {
  worktreeId: string;
  paths: readonly string[];
};
