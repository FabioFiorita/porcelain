import { Effect, Layer, Schema } from 'effect';
import { SqlClient } from 'effect/sql';
import { OverviewStore } from '@porcelain/walkthroughs/ports';
import { walkthroughOverviewSchema } from '@porcelain/walkthroughs/models';

const decodeOverview = Schema.decodeUnknownSync(
  Schema.fromJsonString(walkthroughOverviewSchema),
);

export const sqliteOverviewStoreLayer = Layer.effect(
  OverviewStore,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    return OverviewStore.of({
      read: Effect.fn('OverviewStore.read')(function* (at) {
        const [row] = yield* sql<{
          page: string | null;
          claims: string | null;
        }>`SELECT page, claims FROM walkthrough_overviews WHERE worktree_id = ${at.worktreeId} AND branch = ${at.branch ?? ''}`.pipe(
          Effect.orDie,
        );
        const fields = Object.entries(row ?? {}).flatMap(([name, value]) =>
          value === null ? [] : [`"${name}":${value}`],
        );
        return decodeOverview(`{${fields.join(',')}}`);
      }),
      readHtml: Effect.fn('OverviewStore.readHtml')(function* (input) {
        const [row] = yield* sql<{
          html: string;
        }>`SELECT html FROM walkthrough_overviews WHERE worktree_id = ${input.worktreeId} AND json_extract(page, '$.id') = ${input.pageId}`.pipe(
          Effect.orDie,
        );
        return row?.html;
      }),
      savePage: Effect.fn('OverviewStore.savePage')(function* (at, page, html) {
        yield* sql`INSERT INTO walkthrough_overviews (worktree_id, branch, page, html) VALUES (${at.worktreeId}, ${at.branch ?? ''}, ${JSON.stringify(page)}, ${html}) ON CONFLICT(worktree_id, branch) DO UPDATE SET page = excluded.page, html = excluded.html`.pipe(
          Effect.orDie,
        );
      }),
      saveClaims: Effect.fn('OverviewStore.saveClaims')(function* (at, claims) {
        yield* sql`INSERT INTO walkthrough_overviews (worktree_id, branch, claims) VALUES (${at.worktreeId}, ${at.branch ?? ''}, ${JSON.stringify(claims)}) ON CONFLICT(worktree_id, branch) DO UPDATE SET claims = excluded.claims`.pipe(
          Effect.orDie,
        );
      }),
      saveCheck: Effect.fn('OverviewStore.saveCheck')(function* (input) {
        const rows =
          yield* sql`UPDATE walkthrough_overviews SET claims = json_set(claims, '$.check', json(${JSON.stringify(input.check)})) WHERE worktree_id = ${input.worktreeId} AND json_extract(claims, '$.id') = ${input.claimsId} RETURNING worktree_id`.pipe(
            Effect.orDie,
          );
        return rows.length === 1;
      }),
      failChecking: Effect.fn('OverviewStore.failChecking')(
        function* (failure) {
          const rows = yield* sql<{
            worktreeId: string;
          }>`UPDATE walkthrough_overviews SET claims = json_set(claims, '$.check', json(${JSON.stringify({ status: 'failed', failure })})) WHERE json_extract(claims, '$.check.status') = 'checking' RETURNING worktree_id`.pipe(
            Effect.orDie,
          );
          return rows.map(({ worktreeId }) => worktreeId);
        },
      ),
      remove: Effect.fn('OverviewStore.remove')(function* (at, part) {
        const { worktreeId, branch = '' } = at;
        if (part === 'page')
          yield* sql`UPDATE walkthrough_overviews SET page = NULL, html = NULL WHERE worktree_id = ${worktreeId} AND branch = ${branch}`;
        if (part === 'claims')
          yield* sql`UPDATE walkthrough_overviews SET claims = NULL WHERE worktree_id = ${worktreeId} AND branch = ${branch}`;
        yield* sql`DELETE FROM walkthrough_overviews WHERE worktree_id = ${worktreeId} AND branch = ${branch} AND (${part === undefined ? 1 : 0} = 1 OR (page IS NULL AND claims IS NULL))`;
      }, Effect.orDie),
    });
  }),
);
