export type ChangeSelection = {
  scope: 'staged' | 'unstaged';
  oldPath: string | undefined;
  newPath: string | undefined;
};

export type ChangeDiffContent =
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

export type ChangeDiff = {
  selection: ChangeSelection;
  content: ChangeDiffContent;
};
