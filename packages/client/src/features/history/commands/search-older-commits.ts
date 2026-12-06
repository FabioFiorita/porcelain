import { Effect } from 'effect';
import { Atom } from 'effect/reactivity';
import { HISTORY_SEARCH_PAGES } from '../../../config/limits.ts';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import {
  historyQuery,
  readHistory,
  readHistoryWindow,
} from '../queries/history.ts';
import { commitMatches } from '../rules/search.ts';

export const searchOlderCommits = Atom.family((selection: WorktreeSelection) =>
  Atom.fn(
    Effect.fn('History.searchOlderCommits')(function* (
      _: void,
      get: Atom.FnContext,
    ) {
      const query = get.registry.get(historyQuery(selection));
      const matches = (
        commits: readonly Parameters<typeof commitMatches>[0][],
      ) => commits.filter((commit) => commitMatches(commit, query)).length;
      const readOlder = Effect.callback<void>((resume) => {
        const history = readHistory(selection);
        const before = get.registry.get(history);
        const cancel = get.registry.subscribe(history, (result) => {
          if (result === before || result.waiting) return;
          cancel();
          resume(Effect.void);
        });
        get.registry.set(history, undefined);
        return Effect.sync(cancel);
      });
      let window = yield* get.result(readHistoryWindow(selection), {
        suspendOnWaiting: true,
      });
      const found = matches(window.commits);
      for (
        let page = 0;
        page < HISTORY_SEARCH_PAGES && window.end.kind === 'more';
        page++
      ) {
        yield* readOlder;
        window = yield* get.result(readHistoryWindow(selection), {
          suspendOnWaiting: true,
        });
        if (
          matches(window.commits) > found ||
          get.registry.get(historyQuery(selection)) !== query
        )
          return;
      }
    }),
  ),
);
