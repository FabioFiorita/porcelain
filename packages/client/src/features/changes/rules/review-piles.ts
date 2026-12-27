import type { ReadBranchEditsResponse } from '@porcelain/contracts/changes';
import { type FolderArea, folderAreas } from './folder-areas.ts';
import type { BranchChangeItem } from './review.ts';
import { supportingSection } from './supporting-files.ts';

export const PILES_FROM_FILES = 20;

export type FileEdit = ReadBranchEditsResponse['files'][number];

const pileCopy = {
  code: {
    name: 'Code to read',
    about: 'Code that was written or rewritten.',
  },
  tests: {
    name: 'Tests to read',
    about: 'Tests that were written or changed.',
  },
  repeated: {
    name: 'Same edit in several files',
    about: 'Every edit here was also made in at least two other files.',
  },
  imports: {
    name: 'Only imports changed',
    about: 'Nothing but import lines is different.',
  },
  moves: {
    name: 'Moved files',
    about: 'In a new place with the same content, or with only new imports.',
  },
  'removed-tests': {
    name: 'Removed tests',
    about: 'Test files that no longer exist.',
  },
  removed: {
    name: 'Removed files',
    about: 'Other files that no longer exist.',
  },
  support: {
    name: 'Docs, data and settings',
    about: 'Changed files that are neither code nor tests.',
  },
} as const;

export type PileId = keyof typeof pileCopy;
const pileOrder = [
  'code',
  'tests',
  'repeated',
  'imports',
  'moves',
  'removed-tests',
  'removed',
  'support',
] as const satisfies readonly PileId[];

export function isPileId(value: string): value is PileId {
  return Object.hasOwn(pileCopy, value);
}

export const pileName = (id: PileId) => pileCopy[id].name;

export type PiledFile = BranchChangeItem & { edit: FileEdit | undefined };

export type PileTotals = {
  additions: number;
  deletions: number;
  reviewed: number;
};

type Counted = { files: readonly PiledFile[]; totals: PileTotals };

export type PileArea = Counted & FolderArea<PiledFile>;

export type ReviewPile = Counted & {
  id: PileId;
  name: string;
  about: string;
  areas: readonly PileArea[];
};

function changedLines({ edit }: PiledFile) {
  return (edit?.added ?? 0) + (edit?.removed ?? 0);
}

function pileOf(file: PiledFile): PileId {
  const section = supportingSection({ path: file.path, deleted: false });
  if (file.status === 'deleted')
    return section === 'Tests' ? 'removed-tests' : 'removed';
  const kind = file.edit?.edit;
  if (file.status === 'renamed' && (kind === 'none' || kind === 'imports'))
    return 'moves';
  if (kind === 'imports' || kind === 'repeated') return kind;
  if (section === 'Tests') return 'tests';
  return section === undefined ? 'code' : 'support';
}

function pileTotals(files: readonly PiledFile[]): PileTotals {
  return {
    additions: files.reduce((sum, { edit }) => sum + (edit?.added ?? 0), 0),
    deletions: files.reduce((sum, { edit }) => sum + (edit?.removed ?? 0), 0),
    reviewed: files.filter(({ reviewStatus }) => reviewStatus === 'reviewed')
      .length,
  };
}

const largestFirst = (files: readonly PiledFile[]) =>
  [...files].sort((left, right) => changedLines(right) - changedLines(left));

export function piledFiles(
  items: readonly BranchChangeItem[],
  edits: readonly FileEdit[],
): readonly PiledFile[] {
  const byPath = new Map(edits.map((edit) => [edit.path, edit]));
  return items.map((item) => ({ ...item, edit: byPath.get(item.path) }));
}

export function reviewPiles(
  files: readonly PiledFile[],
): readonly ReviewPile[] {
  const sorted = new Map<PileId, PiledFile[]>();
  for (const file of files) {
    const id = pileOf(file);
    const kept = sorted.get(id);
    if (kept) kept.push(file);
    else sorted.set(id, [file]);
  }
  return pileOrder.flatMap((id): ReviewPile[] => {
    const inside = sorted.get(id);
    if (!inside) return [];
    const areas =
      id === 'code' || id === 'tests'
        ? folderAreas(inside)
            .map(({ folder, files: within }) => ({
              folder,
              files: largestFirst(within),
              totals: pileTotals(within),
            }))
            .sort((left, right) => lines(right.totals) - lines(left.totals))
        : [];
    return [
      {
        id,
        ...pileCopy[id],
        files:
          areas.length > 0
            ? areas.flatMap((area) => area.files)
            : largestFirst(inside),
        totals: pileTotals(inside),
        areas: areas.length > 1 ? areas : [],
      },
    ];
  });
}

function lines({ additions, deletions }: PileTotals) {
  return additions + deletions;
}

export function matchesFilter(path: string, filter: string) {
  const wanted = filter.trim().toLowerCase();
  return wanted === '' || path.toLowerCase().includes(wanted);
}
