export type GitDiffResult =
  | { kind: 'text'; patch: string }
  | {
      kind: 'binary';
      oldObjectId?: string | undefined;
      newObjectId?: string | undefined;
    }
  | { kind: 'metadata-only'; patch: string }
  | {
      kind: 'omitted';
      reason:
        | 'size-limit'
        | 'only-whitespace'
        | 'unsupported-encoding'
        | 'unsupported-submodule';
    };
