import { WalkthroughFailedError } from '@porcelain/walkthroughs/errors';
import { Context, Effect, Layer, Schema } from 'effect';
import { SqlClient } from 'effect/sql';
import {
  WalkthroughStore,
  WalkthroughInventoryReader,
} from '@porcelain/walkthroughs/ports';
import {
  writerProfileSchema,
  answerStateSchema,
  walkthroughVersionSchema,
  callDeciderSchema,
  type CallDecision,
  type CallTarget,
  walkthroughJobSchema,
  walkthroughSettingsSchema,
  writerSchema,
  type WalkthroughWriterChoice,
  type WalkthroughSettings,
  type EvidenceAsset,
  type AnswerState,
  type StoredWalkthroughMessage,
  type WalkthroughFailure,
  type WalkthroughJob,
  type WalkthroughRun,
  type WalkthroughStanding,
} from '@porcelain/walkthroughs/models';

type MessageRow = {
  id: string;
  runId: string;
  worktreeId: string;
  stopTitle: string | null;
  text: string;
  createdAt: string;
  answer: string;
  writer: string | null;
};
type DecisionRow = {
  step: number;
  option: string | null;
  decidedBy: string;
  decidedAt: string;
};
const decodeDecider = Schema.decodeUnknownSync(
  Schema.fromJsonString(callDeciderSchema),
);
const decision = (row: DecisionRow): CallDecision => ({
  step: row.step,
  ...(row.option === null ? {} : { option: row.option }),
  decidedBy: decodeDecider(row.decidedBy),
  decidedAt: row.decidedAt,
});
const decodeWriter = Schema.decodeUnknownSync(
  Schema.fromJsonString(writerSchema),
);
const decodeAnswer = Schema.decodeUnknownSync(
  Schema.fromJsonString(answerStateSchema),
);
const message = (row: MessageRow): StoredWalkthroughMessage => ({
  id: row.id,
  runId: row.runId,
  worktreeId: row.worktreeId,
  stopTitle: row.stopTitle ?? undefined,
  text: row.text,
  createdAt: row.createdAt,
  answer: decodeAnswer(row.answer),
  writer: row.writer === null ? undefined : decodeWriter(row.writer),
});

export const sqliteWalkthroughStoreLayer = Layer.effectContext(
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const decode = Schema.decodeUnknownSync(
      Schema.fromJsonString(walkthroughJobSchema),
    );
    const store = WalkthroughStore.of({
      readProfiles: Effect.fn('WalkthroughStore.readProfiles')(function* () {
        const rows =
          yield* sql`SELECT id, name, provider, home, executable FROM writer_profiles ORDER BY name`.pipe(
            Effect.orDie,
          );
        return Schema.decodeUnknownSync(Schema.Array(writerProfileSchema))(
          rows,
        );
      }),
      changeProfile: Effect.fn('WalkthroughStore.changeProfile')(
        function* (change) {
          if (change.action === 'remove') {
            yield* sql`DELETE FROM writer_profiles WHERE id = ${change.id}`.pipe(
              Effect.orDie,
            );
            return true;
          }
          const rows =
            yield* sql`INSERT INTO writer_profiles(id, name, provider, home, executable) VALUES(lower(hex(randomblob(16))), ${change.name}, ${change.provider}, ${change.home}, ${change.executable}) ON CONFLICT(name) DO NOTHING RETURNING id`.pipe(
              Effect.orDie,
            );
          return rows.length === 1;
        },
      ),
      readDefaultWriter: Effect.fn('WalkthroughStore.readDefaultWriter')(
        function* () {
          const rows = yield* sql<{
            payload: string;
          }>`SELECT payload FROM walkthrough_default_writer WHERE singleton = 1`.pipe(
            Effect.orDie,
          );
          return rows[0]
            ? Schema.decodeUnknownSync(Schema.fromJsonString(writerSchema))(
                rows[0].payload,
              )
            : undefined;
        },
      ),
      saveDefaultWriter: Effect.fn('WalkthroughStore.saveDefaultWriter')(
        function* (writer: WalkthroughWriterChoice) {
          yield* sql`INSERT INTO walkthrough_default_writer (singleton, payload) VALUES (1, ${JSON.stringify(writer)}) ON CONFLICT(singleton) DO UPDATE SET payload = excluded.payload`.pipe(
            Effect.orDie,
          );
        },
      ),
      readSettings: Effect.fn('WalkthroughStore.readSettings')(function* (
        projectId: string,
      ) {
        const rows = yield* sql<{
          payload: string;
        }>`SELECT payload FROM walkthrough_settings WHERE project_id = ${projectId}`.pipe(
          Effect.orDie,
        );
        return rows[0]
          ? Schema.decodeUnknownSync(
              Schema.fromJsonString(walkthroughSettingsSchema),
            )(rows[0].payload)
          : { mode: 'manual' as const, writer: undefined };
      }),
      saveSettings: Effect.fn('WalkthroughStore.saveSettings')(function* (
        projectId: string,
        settings: WalkthroughSettings,
      ) {
        yield* sql`INSERT INTO walkthrough_settings (project_id, payload) VALUES (${projectId}, ${JSON.stringify(settings)}) ON CONFLICT(project_id) DO UPDATE SET payload = excluded.payload`.pipe(
          Effect.orDie,
        );
      }),
      cachePullRequests: Effect.fn('WalkthroughStore.cachePullRequests')(
        function* (
          projectId: string,
          pulls: readonly { branch: string; title: string }[],
        ) {
          return yield* Effect.gen(function* () {
            const before = yield* sql<{
              branch: string;
              title: string;
            }>`SELECT branch, title FROM walkthrough_pull_titles WHERE project_id = ${projectId} ORDER BY branch`;
            const byBranch = new Map<
              string,
              { branch: string; title: string }
            >();
            for (const pull of pulls)
              if (!byBranch.has(pull.branch)) byBranch.set(pull.branch, pull);
            const next = [...byBranch.values()];
            if (
              before.length === next.length &&
              before.every(
                (pull) => byBranch.get(pull.branch)?.title === pull.title,
              )
            )
              return false;
            yield* sql`DELETE FROM walkthrough_pull_titles WHERE project_id = ${projectId}`;
            for (const pull of next)
              yield* sql`INSERT INTO walkthrough_pull_titles (project_id, branch, title) VALUES (${projectId}, ${pull.branch}, ${pull.title})`;
            return true;
          }).pipe(sql.withTransaction, Effect.orDie);
        },
      ),
      readTitles: Effect.fn('WalkthroughStore.readTitles')(function* (
        projectId: string,
      ) {
        return yield* sql<{
          branch: string;
          title: string;
        }>`SELECT branch, title FROM walkthrough_pull_titles WHERE project_id = ${projectId}`.pipe(
          Effect.orDie,
        );
      }),
      deleteClosedPullRequestRuns: Effect.fn(
        'WalkthroughStore.deleteClosedPullRequestRuns',
      )(function* (
        worktreeId: string,
        isClosed: (pullRequest: number) => boolean,
      ) {
        return yield* Effect.gen(function* () {
          const runs = yield* sql<{
            id: string;
            pullRequestNumber: number | null;
          }>`SELECT id, json_extract(payload, '$.run.pullRequestNumber') AS pull_request_number FROM walkthrough_runs WHERE worktree_id = ${worktreeId} AND status <> 'running'`;
          const ids = runs
            .filter(
              (run) =>
                run.pullRequestNumber !== null &&
                isClosed(run.pullRequestNumber),
            )
            .map((run) => run.id);
          if (ids.length === 0) return false;
          yield* sql`DELETE FROM walkthrough_runs WHERE ${sql.in('id', ids)}`;
          return true;
        }).pipe(sql.withTransaction, Effect.orDie);
      }),
      accept: Effect.fn('WalkthroughStore.accept')(function* (
        job: WalkthroughJob,
        automaticKey?: string,
      ) {
        return yield* Effect.gen(function* () {
          if (automaticKey !== undefined) {
            const previous = yield* sql<{
              payload: string | null;
            }>`SELECT walkthrough_runs.payload FROM walkthrough_automatic LEFT JOIN walkthrough_runs ON walkthrough_runs.id = walkthrough_automatic.run_id AND (status <> 'ready' OR json_extract(payload, '$.run.state.content.version') = ${walkthroughVersionSchema.literal}) WHERE pr_key = ${automaticKey}`;
            if (previous[0]) {
              if (previous[0].payload === null)
                return yield* new WalkthroughFailedError({
                  kind: 'other',
                  message:
                    'An automatic walkthrough was already requested for this pull request.',
                });
              return decode(previous[0].payload).run;
            }
          }
          const latest = yield* sql<{
            payload: string;
          }>`SELECT payload FROM walkthrough_runs WHERE worktree_id = ${job.run.worktreeId} AND json_extract(payload, '$.run.branch') IS ${job.run.branch ?? null} AND (status <> 'ready' OR json_extract(payload, '$.run.state.content.version') = ${walkthroughVersionSchema.literal}) ORDER BY sequence DESC LIMIT 1`;
          const current =
            latest[0] === undefined ? undefined : decode(latest[0].payload).run;
          const same =
            current !== undefined &&
            current.state.status !== 'failed' &&
            !(
              current.state.status === 'ready' &&
              current.evidenceUnavailable !== undefined
            ) &&
            current.baseOid === job.run.baseOid &&
            current.baseRef === job.run.baseRef &&
            current.contentTreeOid === job.run.contentTreeOid &&
            current.pullRequestNumber === job.run.pullRequestNumber &&
            current.writer.profile === job.run.writer.profile &&
            current.writer.provider === job.run.writer.provider &&
            current.writer.model === job.run.writer.model &&
            current.writer.effort === job.run.writer.effort;
          const run = same ? current : job.run;
          if (!same)
            yield* sql`INSERT INTO walkthrough_runs (id, worktree_id, head_oid, status, payload) VALUES (${run.id}, ${run.worktreeId}, ${run.headOid}, 'queued', ${JSON.stringify(job)})`;
          if (automaticKey !== undefined)
            yield* sql`INSERT INTO walkthrough_automatic (pr_key, run_id) VALUES (${automaticKey}, ${run.id})`;
          return run;
        }).pipe(sql.withTransaction, Effect.catchTag('SqlError', Effect.die));
      }),
      read: Effect.fn('WalkthroughStore.read')(function* (
        worktreeId: string,
        current?: { branch: string | undefined },
      ) {
        const rows = yield* sql<{
          payload: string;
          branch: string | null;
          readable: number;
        }>`SELECT payload, json_extract(payload, '$.run.branch') AS branch, (status <> 'ready' OR json_extract(payload, '$.run.state.content.version') = ${walkthroughVersionSchema.literal}) AS readable FROM walkthrough_runs WHERE worktree_id = ${worktreeId} ORDER BY sequence DESC`.pipe(
          Effect.orDie,
        );
        const latest = rows.find(
          (row) =>
            current === undefined || row.branch === (current.branch ?? null),
        );
        return latest?.readable === 1 ? decode(latest.payload).run : undefined;
      }),
      findOlderVersion: Effect.fn('WalkthroughStore.findOlderVersion')(
        function* (
          worktreeId: string,
          current: { branch: string | undefined },
        ) {
          const rows =
            yield* sql`SELECT 1 FROM walkthrough_runs WHERE worktree_id = ${worktreeId} AND json_extract(payload, '$.run.branch') IS ${current.branch ?? null} AND status = 'ready' AND json_extract(payload, '$.run.state.content.version') IS NOT ${walkthroughVersionSchema.literal} LIMIT 1`.pipe(
              Effect.orDie,
            );
          return rows.length > 0;
        },
      ),
      listPending: Effect.fn('WalkthroughStore.listPending')(function* () {
        const rows = yield* sql<{
          payload: string;
        }>`SELECT payload FROM walkthrough_runs WHERE status IN ('queued', 'running') ORDER BY sequence`.pipe(
          Effect.orDie,
        );
        return rows.map((row) => decode(row.payload));
      }),
      claim: Effect.fn('WalkthroughStore.claim')(function* (id: string) {
        const rows =
          yield* sql`UPDATE walkthrough_runs SET status = 'running', payload = json_set(payload, '$.run.state', json('{"status":"running"}')) WHERE id = ${id} AND status = 'queued' RETURNING id`.pipe(
            Effect.orDie,
          );
        return rows.length === 1;
      }),
      save: Effect.fn('WalkthroughStore.save')(function* (run: WalkthroughRun) {
        yield* sql`UPDATE walkthrough_runs SET status = ${run.state.status}, payload = json_set(payload, '$.run', json(${JSON.stringify(run)})) WHERE id = ${run.id}`.pipe(
          Effect.orDie,
        );
      }),
      saveAssets: Effect.fn('WalkthroughStore.saveAssets')(function* (
        id: string,
        assets: readonly EvidenceAsset[],
      ) {
        yield* Effect.forEach(
          assets,
          (asset) =>
            sql`INSERT INTO walkthrough_evidence (run_id, asset_id, media_type, caption, bytes) VALUES (${id}, ${asset.id}, ${asset.mediaType}, ${asset.caption}, ${asset.bytes}) ON CONFLICT(run_id, asset_id) DO NOTHING`,
        ).pipe(sql.withTransaction, Effect.asVoid, Effect.orDie);
      }),
      readAsset: Effect.fn('WalkthroughStore.readAsset')(function* (
        id: string,
        assetId: string,
        worktreeId: string,
      ) {
        const rows = yield* sql<{
          assetId: string;
          mediaType: string;
          caption: string;
          bytes: Uint8Array;
        }>`SELECT asset_id, media_type, caption, bytes FROM walkthrough_evidence WHERE run_id = ${id} AND asset_id = ${assetId} AND EXISTS (SELECT 1 FROM walkthrough_runs WHERE id = ${id} AND worktree_id = ${worktreeId})`.pipe(
          Effect.orDie,
        );
        const row = rows[0];
        return row === undefined
          ? undefined
          : {
              id: row.assetId,
              mediaType: row.mediaType,
              caption: row.caption,
              bytes: row.bytes,
            };
      }),
      readJob: Effect.fn('WalkthroughStore.readJob')(function* (runId: string) {
        const rows = yield* sql<{
          payload: string;
        }>`SELECT payload FROM walkthrough_runs WHERE id = ${runId} AND (status <> 'ready' OR json_extract(payload, '$.run.state.content.version') = ${walkthroughVersionSchema.literal})`.pipe(
          Effect.orDie,
        );
        return rows[0] === undefined ? undefined : decode(rows[0].payload);
      }),
      listReadyRuns: Effect.fn('WalkthroughStore.listReadyRuns')(function* (
        worktreeId: string,
      ) {
        const rows = yield* sql<{
          payload: string;
        }>`SELECT payload FROM walkthrough_runs WHERE worktree_id = ${worktreeId} AND status = 'ready' AND json_extract(payload, '$.run.state.content.version') = ${walkthroughVersionSchema.literal} ORDER BY sequence`.pipe(
          Effect.orDie,
        );
        return rows.map((row) => decode(row.payload).run);
      }),
      addMessage: Effect.fn('WalkthroughStore.addMessage')(function* (
        value: StoredWalkthroughMessage,
      ) {
        yield* sql`INSERT INTO walkthrough_messages (id, run_id, worktree_id, stop_title, text, created_at, answer, writer) VALUES (${value.id}, ${value.runId}, ${value.worktreeId}, ${value.stopTitle ?? null}, ${value.text}, ${value.createdAt}, ${JSON.stringify(value.answer)}, ${value.writer === undefined ? null : JSON.stringify(value.writer)})`.pipe(
          Effect.orDie,
        );
      }),
      readMessage: Effect.fn('WalkthroughStore.readMessage')(function* (
        worktreeId: string,
        messageId: string,
      ) {
        const rows =
          yield* sql<MessageRow>`SELECT * FROM walkthrough_messages WHERE id = ${messageId} AND worktree_id = ${worktreeId}`.pipe(
            Effect.orDie,
          );
        return rows[0] === undefined ? undefined : message(rows[0]);
      }),
      listMessages: Effect.fn('WalkthroughStore.listMessages')(function* (
        worktreeId: string,
      ) {
        const rows =
          yield* sql<MessageRow>`SELECT * FROM walkthrough_messages WHERE worktree_id = ${worktreeId} ORDER BY sequence`.pipe(
            Effect.orDie,
          );
        return rows.map(message);
      }),
      readOldestAnswering: Effect.fn('WalkthroughStore.readOldestAnswering')(
        function* () {
          const rows =
            yield* sql<MessageRow>`SELECT * FROM walkthrough_messages WHERE answer_status = 'answering' ORDER BY sequence LIMIT 1`.pipe(
              Effect.orDie,
            );
          return rows[0] === undefined ? undefined : message(rows[0]);
        },
      ),
      settleAnswer: Effect.fn('WalkthroughStore.settleAnswer')(function* (
        messageId: string,
        answer: Exclude<AnswerState, { status: 'answering' }>,
      ) {
        yield* sql`UPDATE walkthrough_messages SET answer_status = ${answer.status}, answer = ${JSON.stringify(answer)} WHERE id = ${messageId} AND answer_status = 'answering'`.pipe(
          Effect.orDie,
        );
      }),
      failAnswering: Effect.fn('WalkthroughStore.failAnswering')(function* (
        failure: WalkthroughFailure,
      ) {
        const rows = yield* sql<{
          worktreeId: string;
        }>`UPDATE walkthrough_messages SET answer_status = 'failed', answer = ${JSON.stringify({ status: 'failed', failure })} WHERE answer_status = 'answering' RETURNING worktree_id`.pipe(
          Effect.orDie,
        );
        return [...new Set(rows.map((row) => row.worktreeId))];
      }),
      requeueAnswer: Effect.fn('WalkthroughStore.requeueAnswer')(function* (
        worktreeId: string,
        messageId: string,
      ) {
        const rows =
          yield* sql`UPDATE walkthrough_messages SET answer_status = 'answering', answer = '{"status":"answering"}' WHERE id = ${messageId} AND worktree_id = ${worktreeId} AND answer_status = 'failed' RETURNING id`.pipe(
            Effect.orDie,
          );
        return rows.length === 1;
      }),
      markOpened: Effect.fn('WalkthroughStore.markOpened')(function* (
        worktreeId: string,
        runId: string,
      ) {
        const rows =
          yield* sql`UPDATE walkthrough_runs SET opened = 1 WHERE worktree_id = ${worktreeId} AND status IN ('ready', 'failed') AND opened = 0 AND sequence <= (SELECT sequence FROM walkthrough_runs WHERE id = ${runId} AND worktree_id = ${worktreeId}) RETURNING id`.pipe(
            Effect.orDie,
          );
        return rows.length > 0;
      }),
      listDecisions: Effect.fn('WalkthroughStore.listDecisions')(function* (
        worktreeId: string,
        runId: string,
      ) {
        const rows =
          yield* sql<DecisionRow>`SELECT step, option, decided_by, decided_at FROM walkthrough_decisions WHERE worktree_id = ${worktreeId} AND run_id = ${runId} ORDER BY step`.pipe(
            Effect.orDie,
          );
        return rows.map(decision);
      }),
      saveDecision: Effect.fn('WalkthroughStore.saveDecision')(function* (
        target: CallTarget,
        value: Omit<CallDecision, 'step'> | undefined,
      ) {
        if (value === undefined) {
          yield* sql`DELETE FROM walkthrough_decisions WHERE worktree_id = ${target.worktreeId} AND run_id = ${target.runId} AND step = ${target.step}`.pipe(
            Effect.orDie,
          );
          return;
        }
        yield* sql`INSERT INTO walkthrough_decisions (run_id, worktree_id, step, call, option, decided_by, decided_at) VALUES (${target.runId}, ${target.worktreeId}, ${target.step}, 0, ${value.option ?? null}, ${JSON.stringify(value.decidedBy)}, ${value.decidedAt}) ON CONFLICT (run_id, step, call) DO UPDATE SET option = excluded.option, decided_by = excluded.decided_by, decided_at = excluded.decided_at`.pipe(
          Effect.orDie,
        );
      }),
    });
    return Context.make(WalkthroughStore, store).pipe(
      Context.add(WalkthroughInventoryReader, {
        readDefaultWriter: () => store.readDefaultWriter(),
        readProject: Effect.fn('WalkthroughInventoryReader.readProject')(
          function* (
            input: Parameters<WalkthroughInventoryReader['readProject']>[0],
          ) {
            const settings = yield* store.readSettings(input.projectId);
            const titles = yield* store.readTitles(input.projectId);
            const walkthroughs = new Map<
              string,
              { title: string | undefined; standing: WalkthroughStanding }
            >();
            for (const { id, branch } of input.worktrees) {
              if (branch === undefined) continue;
              const [latest] = yield* sql<{
                id: string;
                status: WalkthroughRun['state']['status'];
                opened: number;
                readable: number;
              }>`
                SELECT id, status, opened,
                  (status <> 'ready' OR json_extract(payload, '$.run.state.content.version') = ${walkthroughVersionSchema.literal}) AS readable
                FROM walkthrough_runs
                WHERE worktree_id = ${id}
                  AND json_extract(payload, '$.run.branch') = ${branch}
                ORDER BY sequence DESC LIMIT 1
              `.pipe(Effect.orDie);
              if (!latest?.readable) continue;
              const [ready] = yield* sql<{ title: string; openCalls: number }>`
                SELECT json_extract(payload, '$.run.state.content.title') AS title,
                  (
                    SELECT count(*) FROM json_each(payload, '$.run.state.content.stops') AS stop
                    WHERE json_type(stop.value, '$.attention.decision') = 'object'
                      AND NOT EXISTS (
                        SELECT 1 FROM walkthrough_decisions
                        WHERE run_id = walkthrough_runs.id AND step = stop.key + 1
                      )
                  ) AS open_calls
                FROM walkthrough_runs
                WHERE worktree_id = ${id} AND status = 'ready' AND json_extract(payload, '$.run.state.content.version') = ${walkthroughVersionSchema.literal}
                  AND json_extract(payload, '$.run.branch') = ${branch}
                ORDER BY sequence DESC LIMIT 1
              `.pipe(Effect.orDie);
              walkthroughs.set(id, {
                title: ready?.title,
                standing: {
                  runId: latest.id,
                  state:
                    latest.status === 'ready' || latest.status === 'failed'
                      ? latest.status
                      : 'writing',
                  opened: latest.opened === 1,
                  openCalls: ready?.openCalls ?? 0,
                },
              });
            }
            return { settings, titles, walkthroughs };
          },
        ),
      }),
    );
  }),
);
