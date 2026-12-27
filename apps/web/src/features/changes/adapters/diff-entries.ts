import { parsePatchFiles, type FileDiffMetadata } from '@pierre/diffs';
import { contentVersion } from '@/shared/lib/pierre';
import {
  changeId,
  comparisonNote,
  newFileContent,
  changePath,
  type Change,
  type CommitFile,
  type DiffContent,
} from '@porcelain/client/changes/rules';
import {
  commitDiffPath,
  showsWorktreeDiff,
} from '@porcelain/client/changes/rules';

type OrdinaryChange = Extract<Change, { kind: string }>;
type NewFile = Extract<Change, { scope: 'untracked' }>;

type PatchContent = Extract<DiffContent, { patch: string }>;

const patchVersions = new WeakMap<PatchContent, number>();
const parsedPatches = new WeakMap<
  PatchContent,
  { key: string; files: FileDiffMetadata[] }
>();

function patchVersion(content: PatchContent) {
  const known = patchVersions.get(content);
  if (known !== undefined) return known;
  const version = contentVersion(content.patch);
  patchVersions.set(content, version);
  return version;
}

function patchFiles(content: PatchContent, key: string) {
  const parsed = parsedPatches.get(content);
  if (parsed?.key === key) return parsed.files;
  const files = parsePatchFiles(content.patch, {
    cacheKeyPrefix: key,
  }).flatMap((group) => group.files);
  parsedPatches.set(content, { key, files });
  return files;
}

const newFiles = new WeakMap<
  NewFile,
  { text: string; content: PatchContent }
>();

type DiffEntry = {
  id: string;
  kind: 'diff';
  path: string;
  fileDiff: FileDiffMetadata;
  version: number;
  note: string;
};

export function diffEntry(
  change: OrdinaryChange | NewFile,
  content: DiffContent,
): DiffEntry | null {
  if (!showsWorktreeDiff(content)) return null;
  const version = patchVersion(content);
  const files = patchFiles(content, `${changeId(change)}:${version}`);
  const fileDiff = files.length === 1 ? files[0] : undefined;
  if (!fileDiff) return null;
  return {
    id: changeId(change),
    kind: 'diff',
    path: changePath(change),
    fileDiff,
    version,
    note:
      change.scope === 'untracked'
        ? comparisonNote(change)
        : `${change.scope}, ${change.kind}`,
  };
}

export function newFileEntry(change: NewFile, text: string) {
  const known = newFiles.get(change);
  if (known?.text === text) return diffEntry(change, known.content);
  const content = newFileContent(change.path, text);
  newFiles.set(change, { text, content });
  return diffEntry(change, content);
}

type CommitDiffEntry = DiffEntry & {
  lineCounts: { readonly added: number; readonly removed: number };
};

export function commitEntry(
  oid: string,
  file: CommitFile,
  content: DiffContent | undefined,
): CommitDiffEntry | null {
  const path = commitDiffPath(file, content);
  if (!path || content?.kind !== 'text') return null;
  const version = patchVersion(content);
  const files = patchFiles(content, `${oid}:${path}:${version}`);
  const fileDiff = files[0];
  if (!fileDiff) return null;
  return {
    id: `commit:${oid}:${path}`,
    kind: 'diff',
    path,
    fileDiff,
    lineCounts: files
      .flatMap((entry) => entry.hunks)
      .reduce(
        (sum, hunk) => ({
          added: sum.added + hunk.additionLines,
          removed: sum.removed + hunk.deletionLines,
        }),
        { added: 0, removed: 0 },
      ),
    version,
    note: file.status,
  };
}
