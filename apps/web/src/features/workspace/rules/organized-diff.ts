import * as Schema from 'effect/Schema';
import type { BranchChangeItem } from '@porcelain/client/changes/rules';

export const organizedDiffSchema = Schema.Struct({
  base: Schema.String,
  headOid: Schema.String,
  groups: Schema.Array(
    Schema.Struct({
      title: Schema.String,
      why: Schema.String,
      look: Schema.Boolean,
      paths: Schema.Array(Schema.String),
    }),
  ),
});

export type OrganizedDiff = typeof organizedDiffSchema.Type;

export type OrganizedGroup = Omit<OrganizedDiff['groups'][number], 'paths'> & {
  items: readonly BranchChangeItem[];
};

export function organizedGroups(
  { groups }: OrganizedDiff,
  items: readonly BranchChangeItem[],
): readonly OrganizedGroup[] {
  const left = new Map(items.map((item) => [item.path, item]));
  const known = groups.map(({ paths, ...group }) => ({
    ...group,
    items: paths.flatMap((path) => {
      const item = left.get(path);
      left.delete(path);
      return item ? [item] : [];
    }),
  }));
  const added: OrganizedGroup = {
    title: 'Changed since',
    why: 'These files joined the branch after the diff was organized.',
    look: true,
    items: [...left.values()],
  };
  return [added, ...known].filter((group) => group.items.length > 0);
}

export const filesToLookAt = (groups: readonly OrganizedGroup[]) =>
  groups
    .filter(({ look }) => look)
    .reduce((sum, { items }) => sum + items.length, 0);

export const ORGANIZER_MISSING =
  'Install the Claude or Codex command line tool to organize a diff';
