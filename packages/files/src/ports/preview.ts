import type { WorktreeRead } from '@porcelain/effects/worktree';
import { Context, type Effect, type Scope } from 'effect';
import type {
  PreviewFileBytes,
  ReadFileAssetOptions as ReadFileAssetOptionsShape,
  ReadPreviewAssetsOptions as ReadPreviewAssetsOptionsShape,
} from '../models/preview.ts';

export const PreviewFileReader = Context.Service<
  '@porcelain/files/PreviewFileReader',
  {
    readonly open: (input: {
      worktreeId: string;
      path: string;
    }) => Effect.Effect<
      PreviewFileBytes | undefined,
      never,
      WorktreeRead | Scope.Scope
    >;
  }
>('@porcelain/files/PreviewFileReader');

export const ReadFileAssetOptions = Context.Service<
  '@porcelain/files/ReadFileAssetOptions',
  ReadFileAssetOptionsShape
>('@porcelain/files/ReadFileAssetOptions');

export const ReadPreviewAssetsOptions = Context.Service<
  '@porcelain/files/ReadPreviewAssetsOptions',
  ReadPreviewAssetsOptionsShape
>('@porcelain/files/ReadPreviewAssetsOptions');
