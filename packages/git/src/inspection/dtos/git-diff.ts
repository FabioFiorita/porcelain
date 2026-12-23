export type GitDiffResult =
  | { kind: 'text'; patch: string }
  | { kind: 'binary' }
  | { kind: 'metadata-only'; patch: string }
  | {
      kind: 'omitted';
      reason:
        | 'size-limit'
        | 'only-whitespace'
        | 'unsupported-encoding'
        | 'unsupported-submodule';
    };
