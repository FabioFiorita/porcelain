import { useAtom } from '@effect/atom-react';
import { Stack } from 'expo-router';
import { useState, type ComponentRef } from 'react';
import type { TextInput } from 'react-native';
import { historyPlace } from '@porcelain/client/history';
import { Box } from '../../../components/ui/box';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { ErrorState } from '../../../components/ui/error-state';
import { Spinner } from '../../../components/ui/spinner';
import { Text } from '../../../components/ui/text';
import { HistoryList } from '../../../components/ui/history-list';
import { Empty } from '../../../components/ui/empty';
import { Input } from '../../../components/ui/input';
import { restoringSearchBar } from '../../../shared/application/search-bar';
import {
  useHistory,
  useHistorySearch,
  useHistoryStatus,
  type HistorySelection,
} from '../queries/history';
import { commitEntry, type HistoryEnd } from '@porcelain/client/history/rules';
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
  search?: 'content' | 'top-bar';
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
  const value = history.value;
  const search = useHistorySearch(selection, value);
  const [searchBar] = useState(() => restoringSearchBar(search.query));
  const [searchInput] = useState(() => ({
    current: null as ComponentRef<typeof TextInput> | null,
  }));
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
    onSearch: () =>
      searchPlace === 'top-bar'
        ? searchBar.current?.focus()
        : searchInput.current?.focus(),
  });
  const statusValue = Option.getOrUndefined(AsyncResult.value(status.result));
  const branch = statusValue
    ? historyStatus(statusValue, value?.snapshot ?? null)
    : undefined;
  return (
    <Box collapsable={false} className="flex-1" surface="background">
      {searchPlace === 'top-bar' ? (
        <Stack.SearchBar
          ref={searchBar}
          placeholder="Search commits"
          autoCapitalize="none"
          hideWhenScrolling={false}
          onChangeText={(event) => search.setQuery(event.nativeEvent.text)}
          onCancelButtonPress={() => search.setQuery('')}
        />
      ) : null}
      <HistoryList
        key={place.resetId}
        header={
          <Box gap={2} divider="bottom" paddingX={4} paddingY={3}>
            {searchPlace === 'content' &&
            (search.searching || (value?.commits.length ?? 0) > 0) ? (
              <Input
                ref={searchInput}
                accessibilityLabel="Search commits"
                placeholder="Search commits"
                value={search.query}
                onChangeText={search.setQuery}
                autoCapitalize="none"
                autoCorrect={false}
                clearButtonMode="while-editing"
              />
            ) : null}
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
          ? { flat: true, empty: <Empty title={search.empty ?? ''} /> }
          : {
              scrollOffset: place.scrollOffset,
              onScrollOffset: (scrollOffset: number) =>
                setPlace((current) => ({ ...current, scrollOffset })),
            })}
        entries={
          commits.map((commit) => ({
            ...commitEntry(commit),
            time: relativeTime(commit.author.timestamp, Date.now()),
          }))
        }
        loading={
          !search.searching && (history.result.waiting || (!value && !failed))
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
  const end = history.value?.end;
  if (end?.kind === 'failed')
    return (
      <Box padding={4}>
        <ErrorState
          message={end.message}
          retry={{ label: 'Retry', onPress: history.readMore }}
        />
      </Box>
    );
  if (search.pending || end?.kind === 'reading' || end?.kind === 'more')
    return (
      <Box padding={4}>
        <Button
          label="Search older commits"
          variant="tonal"
          pending={search.pending || end?.kind === 'reading'}
          onPress={search.searchOlder}
        />
      </Box>
    );
  if (search.commits.length === 0 || end === undefined) return null;
  return (
    <Box paddingY={4}>
      <Text variant="caption" tone="muted" className="text-center">
        {end.message}
      </Text>
    </Box>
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
