import type { ReadGitStatusResponse } from '@porcelain/contracts/changes';

type Branch = NonNullable<ReadGitStatusResponse['branch']>;
type Stash = Branch['stashes'][number];

export type DiscardedItem = {
  oid: string;
  path: string;
  kind: 'file' | Branch['discarded'][number]['kind'];
};

const SHOWN_FILES = 10;

const DISCARDED_FILE = /^On .+?: Porcelain discarded (.+)$/su;

export const sharedStashes = (stashes: readonly Stash[] | undefined) =>
  (stashes ?? []).filter(({ message }) => !DISCARDED_FILE.test(message));

export function discardedItems(
  branch: Partial<Pick<Branch, 'stashes' | 'discarded'>> | null | undefined,
): DiscardedItem[] {
  return [
    ...(branch?.stashes ?? [])
      .flatMap(({ oid, message }) => {
        const path = DISCARDED_FILE.exec(message)?.[1];
        return path === undefined ? [] : [{ oid, path, kind: 'file' as const }];
      })
      .slice(0, SHOWN_FILES),
    ...(branch?.discarded ?? []),
  ];
}

export function discardedLabel(item: DiscardedItem) {
  return item.kind === 'file' ? item.path : `${item.kind} of ${item.path}`;
}
