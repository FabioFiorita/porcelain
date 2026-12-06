import {
  useAtom,
  useAtomRefresh,
  useAtomSet,
  useAtomValue,
} from '@effect/atom-react';
import {
  historyQuery,
  searchOlderCommits,
  readCommit,
  readHistory,
  readHistoryWindow,
  readFileTimeline,
  readFileTimelineWindow,
} from '@porcelain/client/history';
import { readCommitDiffs, readGitStatus } from '@porcelain/client/changes';
import {
  historySearch,
  type HistoryEnd,
  type HistoryScope,
} from '@porcelain/client/history/rules';
import type { EnvironmentConnection } from '@porcelain/client/access';
import { Option } from 'effect';
import { AsyncResult, type Atom } from 'effect/reactivity';

export type HistorySelection = {
  connection: EnvironmentConnection;
  scope: HistoryScope;
};

export function useHistoryStatus(selection: HistorySelection) {
  const query = readGitStatus(selection);
  return { result: useAtomValue(query), retry: useAtomRefresh(query) };
}

export function useHistory(selection: HistorySelection) {
  return usePagedHistory(readHistory(selection), readHistoryWindow(selection));
}

export function useHistorySearch<
  Commit extends Parameters<typeof historySearch>[0]['commits'][number],
>(
  selection: HistorySelection,
  window: { commits: readonly Commit[]; end: HistoryEnd } | undefined,
) {
  const [query, setQuery] = useAtom(historyQuery(selection));
  const [searching, searchOlder] = useAtom(searchOlderCommits(selection));
  return {
    query,
    setQuery,
    ...historySearch(
      window ?? { commits: [], end: { kind: 'reading' } },
      query,
    ),
    pending: searching.waiting,
    searchOlder: () => searchOlder(undefined),
  };
}

export function useFileTimeline(selection: HistorySelection, path: string) {
  const input = { ...selection, path };
  return usePagedHistory(
    readFileTimeline(input),
    readFileTimelineWindow(input),
  );
}

function usePagedHistory<Page, Window, E>(
  query: Atom.Writable<Atom.PullResult<Page, E>, void>,
  window: Atom.Atom<AsyncResult.AsyncResult<Window, E>>,
) {
  const result = useAtomValue(window);
  const more = useAtomSet(query);
  return {
    result,
    value: Option.getOrUndefined(AsyncResult.value(result)),
    readMore: () => more(undefined),
    retry: useAtomRefresh(query),
  };
}

export function useCommit(
  selection: HistorySelection,
  oid: string,
  parent: number,
) {
  const query = readCommit({ ...selection, oid, parent });
  const result = useAtomValue(query);
  return {
    result,
    value: Option.getOrUndefined(AsyncResult.value(result)),
    retry: useAtomRefresh(query),
  };
}

export function useCommitPatch(
  selection: HistorySelection,
  oid: string,
  parent: number,
  paths: readonly string[],
  chunk: readonly (readonly string[])[] = [paths],
) {
  const query = readCommitDiffs({ ...selection, oid, parent, paths: chunk });
  const result = useAtomValue(query);
  const value = Option.getOrUndefined(AsyncResult.value(result));
  return {
    result,
    value: value?.diffs.find(
      (diff) => diff.paths.join('\0') === paths.join('\0'),
    )?.content,
    retry: useAtomRefresh(query),
  };
}
