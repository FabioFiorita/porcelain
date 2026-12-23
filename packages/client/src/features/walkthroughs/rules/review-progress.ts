import type { ReviewCode } from './walkthrough.ts';

type Item = {
  readonly path: string;
  readonly fingerprint?: string | null | undefined;
  readonly reviewStatus: 'unreviewed' | 'reviewed' | 'stale';
};
export type ReviewItems<B extends Item = Item, W extends Item = Item> = {
  readonly branch: readonly B[];
  readonly worktree: readonly W[];
};

export function closingFiles(steps: readonly ReviewCode[]): ReviewCode[] {
  return steps.map((code, index) => {
    const later = steps.slice(index + 1);
    const last = (side: keyof ReviewCode) =>
      code[side].filter(
        (path) => !later.some((other) => other[side].includes(path)),
      );
    return { branch: last('branch'), worktree: last('worktree') };
  });
}

export function reviewItemsIn<B extends Item, W extends Item>(
  items: ReviewItems<B, W>,
  code: ReviewCode,
): ReviewItems<B, W> {
  return {
    branch: items.branch.filter(({ path }) => code.branch.includes(path)),
    worktree: items.worktree.filter(({ path }) => code.worktree.includes(path)),
  };
}

export function reviewProgress(items: ReviewItems) {
  const reviewed = new Map<string, boolean>();
  for (const item of [...items.branch, ...items.worktree])
    if (item.fingerprint !== null && item.fingerprint !== undefined)
      reviewed.set(
        item.path,
        (reviewed.get(item.path) ?? true) && item.reviewStatus === 'reviewed',
      );
  const done = [...reviewed.values()].filter(Boolean).length;
  return { done, total: reviewed.size, left: reviewed.size - done };
}

export function reviewFilesLabel(left: number) {
  return left === 1 ? 'Mark 1 file reviewed' : `Mark ${left} files reviewed`;
}
