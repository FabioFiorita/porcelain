export type ReadFailure = 'missing' | 'unreadable' | 'changed';

export type TextFailure = ReadFailure | 'unsupported-text';

export type ListFailure = ReadFailure | 'unsupported-name';

export type WriteFailure =
  | ReadFailure
  | 'exists'
  | 'cross-device'
  | 'trash-unavailable'
  | 'too-large'
  | 'no-space';

export type FileLocation = {
  worktreeId: string;
  path: string;
};

export type FileReadInput = {
  worktreeId: string;
  path: string;
  maxBytes: number;
};

export type FileRead =
  | { kind: 'file'; bytes: Uint8Array; revision: string }
  | { kind: 'too-large' }
  | { kind: 'failed'; failure: ReadFailure };

export type TextRead =
  | { kind: 'text'; text: string; byteLength: number; revision: string }
  | { kind: 'too-large' }
  | { kind: 'failed'; failure: TextFailure };

export type ReadTextFileInput = {
  worktreeId: string;
  path: string;
  part?: 'start' | undefined;
};

export type StoredFileInput = {
  worktreeId: string;
  objectId: string;
  maxBytes: number;
};

export type ReadFileVersionInput = {
  worktreeId: string;
  path: string;
  objectId: string;
};

export type FileVersion = {
  worktreeId: string;
  objectId: string;
  text: string;
};

export type ReadTextFileResult = {
  worktreeId: string;
  path: string;
  encoding: 'utf-8';
  byteLength: number;
  text: string;
  contentFingerprint?: string;
};

export type ReadTextFileOptions = { maxBytes: number; startBytes: number };

export type FileWriteInput = {
  worktreeId: string;
  path: string;
  text: string;
  revision: string;
};

export type EntryCreateInput = {
  worktreeId: string;
  path: string;
  entryKind: 'file' | 'directory';
};

export type EntryMoveInput = {
  worktreeId: string;
  path: string;
  destination: string;
};

export type EntryCopyInput = EntryMoveInput & { maxBytes: number };

export type FileWrite =
  | { kind: 'written' }
  | { kind: 'failed'; failure: WriteFailure };

export type FileEdit =
  | { kind: 'write'; path: string; text: string; expectedFingerprint: string }
  | { kind: 'create'; path: string; entryKind: 'file' | 'directory' }
  | { kind: 'move'; path: string; destination: string }
  | { kind: 'trash'; path: string }
  | { kind: 'copy'; path: string; destination: string };

export type EditFileInput = {
  worktreeId: string;
  command: FileEdit;
};

export type EditFileResult = {
  path: string;
  contentFingerprint?: string | undefined;
};

export type EditFileOptions = { maxCurrentBytes: number; maxCopyBytes: number };

export type MoveProblem = { kind: 'into-itself' };
