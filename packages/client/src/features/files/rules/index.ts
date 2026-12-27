export {
  canDropPaths,
  directoryPaths,
  duplicatePath,
  entryName,
  entryTreeActions,
  nextCreatePath,
  selectedDirectories,
  type TreeAction,
} from './tree-actions.ts';
export { type FilesScope } from './scope.ts';
export { fileStartNote } from './file-start-note.ts';
export {
  createEntryErrorMessage,
  fileErrorMessage,
  surfaceErrorMessage,
} from './error-message.ts';
export {
  fileTreeAncestors,
  fileTreeExpansion,
  mergeFileTreeEntries,
  movedPath,
  omittedEntriesText,
  pathInside,
  visibleFileTreeRows,
  withUnlistedSelection,
  type FileTreeEntry,
} from './file-tree.ts';
export {
  fileSearchMatches,
  quickOpenMatches,
  quickOpenLine,
  quickOpenPath,
} from './quick-open.ts';
export { isImagePath, playableKind } from './image-path.ts';
export {
  PREVIEW_BRIDGE_SCRIPT,
  previewHeight,
  previewLinkHref,
  previewScrollTop,
} from './preview-bridge.ts';
export {
  branchChangeMarks,
  branchChangeStatus,
  changeStatus,
  changeStatusMarks,
  worktreeChangeMarks,
  type ChangeStatus,
  type FileChangeMarks,
} from './change-marks.ts';

export {
  canonicalPreferencePath,
  hiddenPathFor,
  hiddenSummary,
  visibleFileTreePaths,
  type SetHiddenInput,
  type SetPinnedInput,
  filePreferenceEntries,
  filePreferenceActions,
  pinnedParentDirectories,
  pinnedFileEntries,
  type PinnedDirectoryState,
  type PinnedFileEntry,
} from './file-preferences.ts';

export {
  completeFileIconRules,
  fileIconToken,
  completeFileIconArtwork,
  completeFileIconColors,
} from './file-icons.ts';
