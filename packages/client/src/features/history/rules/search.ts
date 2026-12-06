import type { HistoryEnd } from './presentation.ts';

type SearchableCommit = {
  readonly oid: string;
  readonly subject: string;
  readonly author: { readonly name: string };
};

export function commitMatches(commit: SearchableCommit, query: string) {
  const needle = query.trim().toLowerCase();
  return (
    commit.oid.startsWith(needle) ||
    commit.subject.toLowerCase().includes(needle) ||
    commit.author.name.toLowerCase().includes(needle)
  );
}

export function historySearch<Commit extends SearchableCommit>(
  window: { readonly commits: readonly Commit[]; readonly end: HistoryEnd },
  query: string,
) {
  if (query.trim() === '')
    return { searching: false, commits: window.commits, empty: undefined };
  const commits = window.commits.filter((commit) =>
    commitMatches(commit, query),
  );
  return {
    searching: true,
    commits,
    empty:
      commits.length > 0 || window.commits.length === 0
        ? undefined
        : window.end.kind === 'end'
          ? 'No commits match.'
          : `No matches in the latest ${window.commits.length} ${window.commits.length === 1 ? 'commit' : 'commits'}.`,
  };
}

export function olderCommitSearch(end: HistoryEnd, running: boolean) {
  const pending = running || end.kind === 'reading';
  return pending || end.kind === 'more' ? { pending } : undefined;
}
