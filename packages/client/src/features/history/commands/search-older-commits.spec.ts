import { expect, it } from '@effect/vitest';
import { Effect } from 'effect';
import { AtomRegistry } from 'effect/reactivity';
import { HISTORY_SEARCH_PAGES } from '../../../config/limits.ts';
import { scopedClientFixture as fixture } from '../../../../spec/kit/client-fixture.ts';
import {
  commit,
  firstPage,
  scope,
} from '../../../../spec/kit/history-pages.ts';
import {
  historyQuery,
  readHistory,
  readHistoryWindow,
} from '../queries/history.ts';
import { searchOlderCommits } from './search-older-commits.ts';

function pages(subjects: readonly string[]) {
  let reads = 0;
  return {
    reads: () => reads,
    read: () => {
      const subject = subjects[reads] ?? `Commit ${reads}`;
      reads++;
      return Promise.resolve(
        Response.json({
          ...firstPage,
          commits: [commit(reads.toString(16).padStart(40, '0'), subject)],
          nextAfter: reads < subjects.length ? firstPage.nextAfter : null,
        }),
      );
    },
  };
}

const searched = Effect.fn(function* (
  history: ReturnType<typeof pages>,
  query: string,
) {
  const subject = yield* fixture(history.read);
  const selection = { connection: subject.connection, scope };
  const stop = subject.registry.mount(readHistoryWindow(selection));
  yield* Effect.addFinalizer(() => Effect.sync(stop));
  yield* AtomRegistry.getResult(subject.registry, readHistory(selection));
  subject.registry.set(historyQuery(selection), query);
  const search = searchOlderCommits(selection);
  const stopSearch = subject.registry.mount(search);
  yield* Effect.addFinalizer(() => Effect.sync(stopSearch));
  subject.registry.set(search, undefined);
  yield* AtomRegistry.getResult(subject.registry, search, {
    suspendOnWaiting: true,
  });
  const window = yield* AtomRegistry.getResult(
    subject.registry,
    readHistoryWindow(selection),
  );
  return {
    subjects: window.commits.map((entry) => entry.subject),
    end: window.end,
  };
});

it.effect('reads older pages until a commit matches, then stops', () =>
  Effect.gen(function* () {
    const history = pages([
      'Newest',
      'Tidy up',
      'Fix the seed',
      'Older',
      'Oldest',
    ]);
    const result = yield* searched(history, 'seed');
    expect(result.subjects).toEqual(['Newest', 'Tidy up', 'Fix the seed']);
    expect(result.end).toEqual({ kind: 'more' });
    expect(history.reads()).toBe(3);
  }),
);

it.effect('reads a bounded number of pages when nothing matches', () =>
  Effect.gen(function* () {
    const history = pages(Array.from({ length: 50 }, (_, n) => `Commit ${n}`));
    const result = yield* searched(history, 'seed');
    expect(history.reads()).toBe(1 + HISTORY_SEARCH_PAGES);
    expect(result.end).toEqual({ kind: 'more' });
  }),
);

it.effect('stops at the start of history', () =>
  Effect.gen(function* () {
    const history = pages(['Newest', 'Older', 'Oldest']);
    const result = yield* searched(history, 'seed');
    expect(history.reads()).toBe(3);
    expect(result.end).toEqual({ kind: 'end', message: 'Start of history.' });
  }),
);
