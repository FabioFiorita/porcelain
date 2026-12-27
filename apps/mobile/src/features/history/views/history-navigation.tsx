import { useAtom, useAtomValue } from '@effect/atom-react';
import { historyPlace, minuteClock } from '@porcelain/client/history';
import { Box } from '../../../components/ui/box';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { ErrorState } from '../../../components/ui/error-state';
import { Spinner } from '../../../components/ui/spinner';
import { Text } from '../../../components/ui/text';
import { HistoryList } from '../../../components/ui/history-list';
import { Empty } from '../../../components/ui/empty';
import {
  useListSearch,
  type ListSearchPlacement,
} from '../../../shared/application/list-search';
import {
  useHistory,
  useHistorySearch,
  useHistoryStatus,
  type HistorySelection,
} from '../queries/history';
import {
  commitEntry,
  olderCommitSearch,
  type HistoryEnd,
} from '@porcelain/client/history/rules';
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
  search?: ListSearchPlacement;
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
  search: searchPlace = 'top-bar',
}: HistoryNavigationProps) {
  const [place, setPlace] = useAtom(
    historyPlace({ ...selection, kind: 'commits' }),
  );
  const history = useHistory(selection);
  const status = useHistoryStatus(selection);
  const failed = AsyncResult.isFailure(history.result);
  const now = useAtomValue(minuteClock);
  const value = history.value;
  const search = useHistorySearch(selection, value);
  const searchField = useListSearch({
    placement: searchPlace,
    label: 'Search commits',
    query: search.query,
    onQuery: search.setQuery,
  });
  const selectedCommit = selected ?? place.selected;
  const commits = search.commits;
  const open = (oid: string) => {
    setPlace((current) => ({ ...current, selected: oid }));
    onOpen(oid, workspace);
  };
  const cursor = useListCursor({
    rows: commits.map((commit) => ({ key: commit.oid })),
    selected: selectedCommit,
    onOpen: open,
    onSearch: searchField.focus,
  });
  const statusValue = Option.getOrUndefined(AsyncResult.value(status.result));
  const branch = statusValue
    ? historyStatus(statusValue, value?.snapshot ?? null)
    : undefined;
  return (
    <Box collapsable={false} className="flex-1" surface="background">
      {searchField.topBar}
      {searchField.field ? (
        <Box paddingX={4} paddingY={2}>
          {searchField.field}
        </Box>
      ) : null}
      <HistoryList
        key={`${place.resetId}:${search.searching ? 'search' : 'history'}`}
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
        {...(branch?.uncommitted === undefined || search.searching
          ? {}
          : { uncommitted: branch.uncommitted, onOpenUncommitted })}
        {...(selectedCommit === undefined ? {} : { selected: selectedCommit })}
        highlighted={cursor.highlighted}
        {...(search.searching
          ? {
              flat: true,
              ...(search.empty === undefined
                ? {}
                : { empty: <Empty title={search.empty} /> }),
            }
          : {
              scrollOffset: place.scrollOffset,
              onScrollOffset: (scrollOffset: number) =>
                setPlace((current) => ({ ...current, scrollOffset })),
            })}
        entries={commits.map((commit) => ({
          ...commitEntry(commit),
          time: relativeTime(commit.author.timestamp, now),
        }))}
        loading={
          (!value && !failed) || (!search.searching && history.result.waiting)
        }
        hasMore={!search.searching && value?.end.kind === 'more'}
        onLoadMore={history.readMore}
        onSelect={(oid) => {
          cursor.claim();
          open(oid);
        }}
        footer={
          search.searching ? (
            <SearchFooter history={history} search={search} />
          ) : (
            <HistoryFooter history={history} />
          )
        }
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

function SearchFooter({
  history,
  search,
}: {
  history: ReturnType<typeof useHistory>;
  search: ReturnType<typeof useHistorySearch>;
}) {
  const value = history.value;
  const older = value && olderCommitSearch(value.end, search.pending);
  if (older)
    return (
      <Box padding={4}>
        <Button
          label="Search older commits"
          variant="tonal"
          pending={older.pending}
          onPress={search.searchOlder}
        />
      </Box>
    );
  return (
    <HistoryFooter
      history={{
        ...history,
        value: value && { ...value, commits: search.commits },
      }}
    />
  );
}

export function HistoryFooter({
  history,
}: {
  history: {
    result: AsyncResult.AsyncResult<unknown, unknown>;
    value: { commits: readonly unknown[]; end: HistoryEnd } | undefined;
    retry: () => void;
    readMore: () => void;
  };
}) {
  const value = history.value;
  if (!value) {
    if (AsyncResult.isFailure(history.result))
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
  const end = value.end;
  if (end.kind === 'failed')
    return (
      <Box padding={4}>
        <ErrorState
          message={end.message}
          retry={{ label: 'Retry', onPress: history.readMore }}
        />
      </Box>
    );
  if (end.kind === 'reading') return <Spinner />;
  if (end.kind === 'more')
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
        {end.message}
      </Text>
    </Box>
  );
}
