export { readTextFile, readTextFileStart } from './queries/text.ts';
export { fileVersionFailure, readFileVersion } from './queries/version.ts';
export {
  directoryListing,
  readDirectories,
  refreshDirectories,
  type DirectorySelection,
} from './queries/directory.ts';
export { readDirectory } from './queries/directory.ts';
export { readWorktreePaths } from './queries/paths.ts';
export { searchWorktreeText } from './queries/text-search.ts';
export { readAsset } from './queries/asset.ts';
export {
  editFile,
  fileEditing,
  retainFileDraft,
  moveFileEntries,
  completeFileDraft,
} from './commands/edit-file.ts';
export {
  FileDrafts,
  FileDraftTiming,
  readFileDrafts,
  type FileDraftHandle,
  type FileDraftState,
} from './store.ts';
export type { FileDraftWriteFailure } from './ports/file-draft-writer.ts';

export { readHtmlPreview } from './queries/html-preview.ts';
export { readPreviewAsset } from './queries/preview-asset.ts';
export {
  type HtmlPreview,
  HtmlPreviewPlatform,
  HtmlPreviewUnavailable,
} from './ports/html-preview-platform.ts';
export { collectHtmlAssets } from './commands/html-assets.ts';
export type {
  PreviewAssetFailure,
  PreviewAssetSource,
} from './ports/html-preview-platform.ts';
