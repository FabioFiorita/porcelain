import type { Stream, Effect } from 'effect';
import type { WorktreeRead } from '@porcelain/effects/worktree';

export type PreviewAsset =
  | { kind: 'asset'; path: string; mediaType: string; base64: string }
  | { kind: 'stream'; path: string }
  | { kind: 'unavailable'; path: string };

export type PreviewFileBytes = {
  readonly size: number;
  readonly revision: string;
  readonly bytes: (
    start: number,
    end: number,
  ) => Stream.Stream<Uint8Array, unknown>;
};

export type PreviewFile = PreviewFileBytes & { readonly mediaType: string };

export type ReadPreviewAssetsInput = {
  worktreeId: string;
  document: string;
  paths: readonly string[];
  canStream?: (path: string) => Effect.Effect<boolean, never, WorktreeRead>;
};

export type ReadPreviewAssetsResult = {
  assets: PreviewAsset[];
};

export type ReadPreviewAssetsOptions = {
  maxAssetBytes: number;
  maxTotalBytes: number;
  maxPathLength: number;
  base64ChunkBytes: number;
};

export type ReadFileAssetInput = {
  worktreeId: string;
  path: string;
  objectId?: string | undefined;
};

export type ReadFileAssetResult = {
  path: string;
  mediaType: string;
  base64: string;
};

export type ReadFileAssetOptions = {
  maxBytes: number;
  base64ChunkBytes: number;
};
