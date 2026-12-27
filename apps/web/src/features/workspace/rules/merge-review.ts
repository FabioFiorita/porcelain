import * as Schema from 'effect/Schema';
import type { BranchChangeItem } from '@porcelain/client/changes/rules';
import { shortOid } from '@porcelain/client/history/rules';
import type {
  ClaimPlace,
  OverviewClaims,
  ReviewClaim,
} from '@porcelain/client/walkthroughs/rules';

export const notesSchema = Schema.Record(Schema.String, Schema.String);

type ClaimPart = ReviewClaim['parts'][number];

export type CountedClaim = {
  claim: ReviewClaim;
  explained: boolean;
  items: readonly BranchChangeItem[];
  left: number;
};

const UNEXPLAINED: ReviewClaim = {
  id: 'unexplained',
  title: 'Files that no claim explains',
  ships: true,
  facts: {
    added: 0,
    deleted: 0,
    moved: 0,
    edited: 0,
    linesAdded: 0,
    linesRemoved: 0,
  },
  parts: [],
  compare: [],
  watch: [],
};

export function countedClaims(
  claims: readonly ReviewClaim[],
  items: readonly BranchChangeItem[],
): readonly CountedClaim[] {
  const byPath = new Map(items.map((item) => [item.path, item]));
  const explained = claims.map((claim): CountedClaim => {
    const own = claim.parts.flatMap(({ files }) =>
      files.flatMap((path) => {
        const item = byPath.get(path);
        byPath.delete(path);
        return item ? [item] : [];
      }),
    );
    return { claim, explained: true, items: own, left: unreviewed(own) };
  });
  const rest = [...byPath.values()];
  return rest.length === 0
    ? explained
    : [
        ...explained,
        {
          claim: UNEXPLAINED,
          explained: false,
          items: rest,
          left: unreviewed(rest),
        },
      ];
}

export type MergePart = {
  id: string;
  name: string;
  part: ClaimPart | undefined;
  items: readonly BranchChangeItem[];
  left: number;
};

export function mergeParts({
  claim,
  items,
}: CountedClaim): readonly MergePart[] {
  if (claim.parts.length === 0)
    return [
      {
        id: 'files',
        name: 'The files',
        part: undefined,
        items,
        left: unreviewed(items),
      },
    ];
  const byPath = new Map(items.map((item) => [item.path, item]));
  return claim.parts.map((part, index) => {
    const own = part.files.flatMap((path) => byPath.get(path) ?? []);
    return {
      id: `part:${index}`,
      name: part.title,
      part,
      items: own,
      left: unreviewed(own),
    };
  });
}

const unreviewed = (items: readonly BranchChangeItem[]) =>
  items.filter(({ reviewStatus }) => reviewStatus !== 'reviewed').length;

export const filesLeft = (claims: readonly CountedClaim[]) =>
  claims.reduce((sum, { left }) => sum + left, 0);

export function claimFacts({
  added,
  deleted,
  moved,
  edited,
  linesAdded,
  linesRemoved,
}: ReviewClaim['facts']) {
  const files = [
    [edited, 'edited'],
    [added, 'added'],
    [moved, 'moved without a change'],
    [deleted, 'deleted'],
  ] as const;
  const named = files
    .filter(([count]) => count > 0)
    .map(([count, what]) => `${count.toLocaleString('en')} ${what}`);
  const lines =
    linesAdded + linesRemoved === 0
      ? ''
      : ` ${linesAdded.toLocaleString('en')} lines added, ${linesRemoved.toLocaleString('en')} removed.`;
  return named.length === 0 ? '' : `${named.join(', ')}.${lines}`;
}

export type ClaimStanding =
  | { readonly state: 'checking' }
  | { readonly state: 'unchecked' }
  | {
      readonly state: 'holds' | 'partly' | 'unproven';
      readonly note: string;
    };

export function claimStanding(
  check: OverviewClaims['check'],
  id: string,
): ClaimStanding {
  if (check.status === 'checking') return { state: 'checking' };
  if (check.status === 'failed') return { state: 'unchecked' };
  const found = check.verdicts.find(({ claim }) => claim === id);
  return found
    ? { state: found.verdict, note: found.note }
    : { state: 'unchecked' };
}

export function placeText({ patch, text, side }: ClaimPlace) {
  if (text !== undefined) return (text.split('\n')[0] ?? '').trim();
  const mark = side === 'old' ? '-' : '+';
  const lines = (patch ?? '').split('\n');
  const start = lines.findIndex((line) => line.startsWith('@@'));
  const code = lines.slice(start + 1);
  const line = code.find((entry) => entry.startsWith(mark)) ?? code[0] ?? '';
  return line.slice(1).trim();
}

export function notesForAgent(
  { headOid, items }: OverviewClaims,
  notes: typeof notesSchema.Type,
) {
  const asked = [...items, UNEXPLAINED].flatMap(({ id, title }) => {
    const note = notes[id]?.trim();
    return note ? [`${title}\n${note}`] : [];
  });
  return `Before this is merged (reviewed at ${shortOid(headOid)}), please settle this:\n\n${asked
    .map((note, index) => `${index + 1}. ${note}`)
    .join('\n\n')}\n`;
}
