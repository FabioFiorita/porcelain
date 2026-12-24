import { useChangeDiffs } from '@/features/changes/index';
import { useTextContents } from '@/features/files/index';
import {
  diffSelection,
  type ReviewChangeItem,
  type ReviewScope,
} from '@porcelain/client/changes/rules';
import type { Connection } from '@/shared/workspace/connection';

export function useChangeCode({
  scope,
  connection,
  items,
  hideWhitespace,
  hidden,
}: {
  scope: ReviewScope;
  connection: Connection;
  items: readonly ReviewChangeItem[];
  hideWhitespace: boolean;
  hidden: boolean;
}) {
  const statusToken = items[0]?.statusToken ?? '';
  const diffs = useChangeDiffs(
    scope,
    connection,
    statusToken,
    items[0]?.read ?? 0,
    items.flatMap((item) =>
      item.comparisons.some(
        (change) => change.scope === 'staged' || change.scope === 'unstaged',
      )
        ? [{ path: item.path, fingerprint: item.fingerprint }]
        : [],
    ),
    items.flatMap((item) =>
      item.comparisons.flatMap((change) => {
        const selection = diffSelection(change);
        return selection ? [selection] : [];
      }),
    ),
    hideWhitespace,
  );
  const untracked = useTextContents(
    connection,
    scope,
    hidden
      ? []
      : items.flatMap((item) =>
          item.comparisons.flatMap((change) =>
            change.scope === 'untracked' ? [change.path] : [],
          ),
        ),
  );
  return { diffs, untracked };
}
