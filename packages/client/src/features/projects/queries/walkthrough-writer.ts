import { Effect } from 'effect';
import { AsyncResult, Atom, Reactivity } from 'effect/reactivity';
import type { RuntimeConnection } from '../../../shared/api/connection.ts';
import { requestApi } from '../../../shared/api/client.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import { WALKTHROUGH_WRITER_IDLE_MS } from '../../../config/limits.ts';
import { queryKeys } from '../../../shared/api/query-keys.ts';
import {
  walkthroughWriterChoiceStatus,
  walkthroughWriterStatus,
  type WriterSettings,
} from '../rules/walkthrough-writer.ts';
import { nextWalkthroughWriter } from '../store/walkthrough-writer.ts';

function walkthroughWriterCheck<E>(
  result: AsyncResult.AsyncResult<WriterSettings, E>,
) {
  const settings = AsyncResult.isSuccess(result) ? result.value : undefined;
  return {
    status: settings && walkthroughWriterStatus(settings),
    failed: AsyncResult.isFailure(result),
    noWriters: settings?.models.length === 0,
  };
}

const writerSettings = Atom.family((connection: RuntimeConnection) =>
  Atom.family((projectId: string | undefined) =>
    clientRuntime(connection)
      .atom(
        requestApi(connection, (api) =>
          api.walkthroughs.readWalkthroughWriterSettings({
            query: { projectId },
          }),
        ),
      )
      .pipe(
        connection.atoms.withReactivity([
          queryKeys.inventory(connection.environmentId),
          queryKeys.walkthroughWriterCatalog(connection.environmentId),
        ]),
        Atom.setIdleTTL(WALKTHROUGH_WRITER_IDLE_MS),
      ),
  ),
);

export function readWalkthroughWriterSettings(
  connection: RuntimeConnection,
  projectId?: string,
) {
  return writerSettings(connection)(projectId);
}

export function refreshWalkthroughWriterCatalog(connection: RuntimeConnection) {
  return requestApi(connection, (api) =>
    api.walkthroughs.readWalkthroughWriterSettings({
      query: { refresh: 'true' },
    }),
  ).pipe(
    Effect.ensuring(
      Reactivity.invalidate([
        queryKeys.walkthroughWriterCatalog(connection.environmentId),
      ]),
    ),
  );
}

export const recheckWalkthroughWriterSettings = Atom.family(
  (connection: RuntimeConnection) =>
    clientRuntime(connection).fn((_: void) =>
      refreshWalkthroughWriterCatalog(connection),
    ),
);

export const walkthroughWriter = Atom.family(
  ({
    connection,
    scope,
  }: {
    readonly connection: RuntimeConnection;
    readonly scope: { readonly projectId: string; readonly worktreeId: string };
  }) =>
    Atom.writable(
      (get) => {
        const result = get(
          readWalkthroughWriterSettings(connection, scope.projectId),
        );

        const settings = AsyncResult.isSuccess(result)
          ? result.value
          : undefined;
        const next = settings
          ? get(
              nextWalkthroughWriter(connection, scope, settings.writer.profile),
            )
          : undefined;
        const check = walkthroughWriterCheck(result);
        return {
          ...check,
          status:
            next && settings
              ? walkthroughWriterChoiceStatus(next, settings)
              : check.status,
          settings,
          writer: next ?? settings?.writer,
          next,
          checking:
            result.waiting ||
            get(recheckWalkthroughWriterSettings(connection)).waiting,
        };
      },
      (ctx, writer: WriterSettings['writer'] | undefined) => {
        const result = ctx.get(
          readWalkthroughWriterSettings(connection, scope.projectId),
        );
        if (AsyncResult.isSuccess(result))
          ctx.set(
            nextWalkthroughWriter(
              connection,
              scope,
              result.value.writer.profile,
            ),
            writer,
          );
      },
    ),
);
