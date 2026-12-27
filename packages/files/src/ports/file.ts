import type { WorktreeRead, WorktreeWrite } from '@porcelain/effects/worktree';
import { type Effect, Context } from 'effect';
import type {
  FileRead,
  FileReadInput,
  TextRead,
  FileLocation,
  EntryCopyInput,
  EntryCreateInput,
  EntryMoveInput,
  FileWrite,
  FileWriteInput,
  EditFileOptions as EditFileOptionsShape,
  ReadTextFileOptions as ReadTextFileOptionsShape,
  StoredFileInput,
} from '../models/file.ts';

export interface FileReader {
  read(input: FileReadInput): Effect.Effect<FileRead, never, WorktreeRead>;
  readText(input: FileReadInput): Effect.Effect<TextRead, never, WorktreeRead>;
  readTextStart(
    input: FileReadInput,
  ): Effect.Effect<TextRead, never, WorktreeRead>;
}

export const FileReader = Context.Service<
  '@porcelain/files/FileReader',
  FileReader
>('@porcelain/files/FileReader');

export interface FileWriter {
  write(input: FileWriteInput): Effect.Effect<FileWrite, never, WorktreeWrite>;
  create(
    input: EntryCreateInput,
  ): Effect.Effect<FileWrite, never, WorktreeWrite>;
  move(input: EntryMoveInput): Effect.Effect<FileWrite, never, WorktreeWrite>;
  trash(input: FileLocation): Effect.Effect<FileWrite, never, WorktreeWrite>;
  copy(input: EntryCopyInput): Effect.Effect<FileWrite, never, WorktreeWrite>;
}

export const FileWriter = Context.Service<
  '@porcelain/files/FileWriter',
  FileWriter
>('@porcelain/files/FileWriter');

export interface StoredFileReader {
  read(input: StoredFileInput): Effect.Effect<FileRead, never, WorktreeRead>;
  readText(
    input: StoredFileInput,
  ): Effect.Effect<TextRead, never, WorktreeRead>;
  isObject(
    content: string | Uint8Array,
    byteLength: number,
    objectId: string,
  ): boolean;
}

export const StoredFileReader = Context.Service<
  '@porcelain/files/StoredFileReader',
  StoredFileReader
>('@porcelain/files/StoredFileReader');

export const EditFileOptions = Context.Service<
  '@porcelain/files/EditFileOptions',
  EditFileOptionsShape
>('@porcelain/files/EditFileOptions');

export const ReadTextFileOptions = Context.Service<
  '@porcelain/files/ReadTextFileOptions',
  ReadTextFileOptionsShape
>('@porcelain/files/ReadTextFileOptions');
