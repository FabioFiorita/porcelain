import type { WorktreeRead } from '@porcelain/effects/worktree';
import { type Effect, Context } from 'effect';
import type {
  DirectoryRead,
  DirectoryReadInput,
  IgnoredEntriesReadInput,
  ListDirectoryOptions as ListDirectoryOptionsShape,
} from '../models/directory.ts';

export interface DirectoryReader {
  list(
    input: DirectoryReadInput,
  ): Effect.Effect<DirectoryRead, never, WorktreeRead>;
}

export const DirectoryReader = Context.Service<
  '@porcelain/files/DirectoryReader',
  DirectoryReader
>('@porcelain/files/DirectoryReader');

export interface IgnoredEntriesReader {
  read(
    input: IgnoredEntriesReadInput,
  ): Effect.Effect<ReadonlySet<string>, never, WorktreeRead>;
}

export const IgnoredEntriesReader = Context.Service<
  '@porcelain/files/IgnoredEntriesReader',
  IgnoredEntriesReader
>('@porcelain/files/IgnoredEntriesReader');

export const ListDirectoryOptions = Context.Service<
  '@porcelain/files/ListDirectoryOptions',
  ListDirectoryOptionsShape
>('@porcelain/files/ListDirectoryOptions');
