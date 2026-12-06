import { useAtom } from '@effect/atom-react';
import { historyPlace } from '@porcelain/client/history';
import { Box } from '../../../components/ui/box';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { ErrorState } from '../../../components/ui/error-state';
import { Spinner } from '../../../components/ui/spinner';
import { Text } from '../../../components/ui/text';
import { HistoryList } from '../../../components/ui/history-list';
import {
  useHistory,
  useHistoryStatus,
  type HistorySelection,
} from '../queries/history';
import { commitEntry, historyBoundary } from '@porcelain/client/history/rules';
import { historyStatus } from '../rules/status';
import { relativeTime } from '@porcelain/client/history/rules';
import { GitMenu } from '../../git-actions';
import { Button } from '../../../components/ui/button';
import { useListCursor } from '../../../shared/application/key-commands';

type HistoryNavigationProps = {
  selection: HistorySelection;
  workspace: string;
  selected?: string | undefined;
  onOpen: (oid: string, workspace: string) => void;
  onOpenUncommitted?: (() => void) | undefined;
  active?: boolean;
};

export function HistoryNavigation(props: HistoryNavigationProps) {
  return props.active === false ? null : (
    <HistoryNavigationContent {...props} />
  );
}

function HistoryNavigationContent({
  selection,
  workspace,
  selected,
  onOpen,
  onOpenUncommitted,
}: HistoryNavigationProps) {
  const [place, setPlace] = useAtom(
    historyPlace({ ...selection, kind: 'commits' }),
  );
  const history = useHistory(selection);
  const status = useHistoryStatus(selection);
  const failed = AsyncResult.isFailure(history.result);
  const value = history.value;
  const selectedCommit = selected ?? place.selected;
  const commits = value?.commits ?? [];
  const open = (oid: string) => {
    setPlace((current) => ({ ...current, selected: oid }));
    onOpen(oid, workspace);
  };
  const cursor = useListCursor({
    rows: commits.map((commit) => ({ key: commit.oid })),
    selected: selectedCommit,
    onOpen: open,
  });
  const statusValue = Option.getOrUndefined(AsyncResult.value(status.result));
  const branch = statusValue
    ? historyStatus(statusValue, value?.snapshot ?? null)
    : undefined;
  return (
    <Box collapsable={false} className="flex-1" surface="background">
      <HistoryList
        key={place.resetId}
        header={
          <Box gap={2} divider="bottom" paddingX={4} paddingY={3}>
            <BranchStatus status={status} branch={branch} />
            <GitMenu selection={selection} />
            {value?.restarted ? (
              <Text variant="caption" tone="muted">
                History changed. Showing it from the top.
              </Text>
            ) : null}
          </Box>
        }
        {...(branch?.uncommitted === undefined
          ? {}
          : { uncommitted: branch.uncommitted, onOpenUncommitted })}
        {...(selectedCommit === undefined ? {} : { selected: selectedCommit })}
        highlighted={cursor.highlighted}
        scrollOffset={place.scrollOffset}
        onScrollOffset={(scrollOffset) =>
          setPlace((current) => ({ ...current, scrollOffset }))
        }
        entries={
          value?.commits.map((commit) => ({
            ...commitEntry(commit),
            time: relativeTime(commit.author.timestamp, Date.now()),
          })) ?? []
        }
        loading={history.result.waiting || (!value && !failed)}
        hasMore={Boolean(value?.nextAfter) && !failed}
        onLoadMore={history.readMore}
        onSelect={(oid) => {
          cursor.claim();
          open(oid);
        }}
        footer={<HistoryFooter history={history} />}
        unavailable={failed && !value}
      />
    </Box>
  );
}

function BranchStatus({
  status,
  branch,
}: {
  status: ReturnType<typeof useHistoryStatus>;
  branch: ReturnType<typeof historyStatus> | undefined;
}) {
  if (branch)
    return (
      <>
        <Text
          variant="code"
          weight="medium"
          numberOfLines={1}
          accessibilityLabel={branch.name}
        >
          {branch.name}
        </Text>
        {branch.counts !== null ? (
          <Text variant="caption" tone="muted">
            {branch.counts}
          </Text>
        ) : null}
        <Text
          variant="caption"
          tone="muted"
          numberOfLines={1}
          accessibilityLabel={branch.upstream}
        >
          {branch.upstream}
        </Text>
      </>
    );
  if (AsyncResult.isFailure(status.result))
    return (
      <ErrorState
        message="Couldn't load branch status. The computer may be unreachable."
        retry={{
          label: 'Retry branch status',
          onPress: status.retry,
          pending: status.result.waiting,
        }}
      />
    );
  return null;
}

export function HistoryFooter({
  history,
  startLabel,
}: {
  startLabel?: string;
  history: {
    result: AsyncResult.AsyncResult<unknown, unknown>;
    value:
      | {
          commits: readonly unknown[];
          nextAfter: unknown;
          boundary: 'shallow' | 'wide' | null;
        }
      | undefined;
    retry: () => void;
    readMore: () => void;
  };
}) {
  const value = history.value;
  const failed = AsyncResult.isFailure(history.result);
  if (!value) {
    if (failed)
      return (
        <Box padding={4}>
          <ErrorState
            message="Couldn't load history"
            retry={{ label: 'Retry', onPress: history.retry }}
          />
        </Box>
      );
    return <Spinner />;
  }
  if (failed && value.nextAfter)
    return (
      <Box padding={4}>
        <ErrorState
          message="Couldn't load older commits"
          retry={{ label: 'Retry', onPress: history.readMore }}
        />
      </Box>
    );
  if (history.result.waiting) return <Spinner />;
  if (value.nextAfter)
    return (
      <Box padding={4}>
        <Button
          label="Load older commits"
          variant="tonal"
          onPress={history.readMore}
        />
      </Box>
    );
  if (value.commits.length === 0) return null;
  return (
    <Box paddingY={4}>
      <Text variant="caption" tone="muted" className="text-center">
        {value.boundary === null && startLabel
          ? startLabel
          : historyBoundary(value.boundary)}
      </Text>
    </Box>
  );
}
