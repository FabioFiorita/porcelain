import { clientRuntime } from './runtime.ts';
import { requestApi, type PorcelainApi } from './client.ts';
import type { WorktreeSelection } from './connection.ts';
import { type Cause, Effect, Option, Stream } from 'effect';
import { Atom, AtomRegistry, AsyncResult } from 'effect/reactivity';
import type { ConfirmedResource } from './confirmed-resource.ts';
import type { RuntimeConnection, WorktreeScope } from './connection.ts';
import { queryKeys } from './query-keys.ts';
import { currentAnswerEffect } from './stale-answer.ts';
import type { ConnectionError } from './connection-error.ts';
import { ReadSubscriptions } from './read-subscriptions.ts';
import { READ_RETAIN_IDLE_MS } from '../../config/limits.ts';

type WorktreeReadOptions = {
  paths?: readonly string[];
  refresh?: 'after-settling';
};

export function worktreeRead<A, E, R>(
  connection: RuntimeConnection,
  scope: WorktreeScope,
  surface: readonly unknown[],
  read: Effect.Effect<A, E, R>,
  runtime: Atom.AtomRuntime<R | ReadSubscriptions>,
  paths: readonly string[] = [],
  refresh?: WorktreeReadOptions['refresh'],
) {
  const request = runtime.atom((get) =>
    Effect.gen(function* () {
      const subscriptions = yield* ReadSubscriptions;
      yield* subscriptions.retain({
        ...scope,
        paths,
        surface: String(surface[0]),
        settled: AtomRegistry.getResult(get.registry, atom, {
          suspendOnWaiting: true,
        }).pipe(Effect.ignore, Effect.asVoid),
      });
      const result = yield* read;
      yield* currentAnswerEffect(connection);
      return result;
    }),
  );
  const atom: Atom.Atom<AsyncResult.AsyncResult<A, E | ConnectionError>> =
    refreshAfterSettling(
      connection,
      scope,
      surface,
      request.pipe(Atom.setIdleTTL(0)),
      refresh === 'after-settling'
        ? (result) => result.waiting
        : (result) => result.waiting && AsyncResult.isInitial(result),
    );
  return atom;
}

function refreshAfterSettling<A, E>(
  connection: RuntimeConnection,
  scope: WorktreeScope,
  surface: readonly unknown[],
  read: Atom.Atom<AsyncResult.AsyncResult<A, E>>,
  unfinished: (result: AsyncResult.AsyncResult<A, E>) => boolean,
) {
  const invalidation = reactiveRead(
    connection,
    scope,
    surface,
    Atom.make(() => Symbol()),
  );
  return Atom.transform(read, (get) => {
    let pending = false;
    const dispatcher = get.registry.schedulerAsync.makeDispatcher();
    const refresh = () => {
      if (!pending || unfinished(get.once(read))) return;
      pending = false;
      get.refresh(read);
    };
    get.addFinalizer(() => {
      pending = false;
    });
    get.subscribe(invalidation, () => {
      pending = true;
      refresh();
    });
    get.subscribe(read, (result) => {
      get.setSelf(result);
      if (pending && !result.waiting) dispatcher.scheduleTask(refresh, 0);
    });
    return get.once(read);
  });
}

export function retainRead<A, E>(
  read: Atom.Atom<AsyncResult.AsyncResult<A, E>>,
) {
  type Retained = {
    result: AsyncResult.AsyncResult<A, E>;
    owner: Atom.Atom<AsyncResult.AsyncResult<A, E>>;
  };
  const retained = Atom.writable(
    (): Retained => ({ result: AsyncResult.initial(), owner: answer }),
    (get, value: Retained) => get.setSelf(value),
  ).pipe(Atom.setIdleTTL(READ_RETAIN_IDLE_MS));
  const answer: Atom.Atom<AsyncResult.AsyncResult<A, E>> = Atom.transform(
    read,
    (get) => {
      const previous = get(retained).result;
      const result = get(read);
      if (
        AsyncResult.isSuccess(result) &&
        !result.waiting &&
        previous !== result
      )
        get.set(retained, { result, owner: answer });
      if (AsyncResult.isInitial(result)) return AsyncResult.waiting(previous);
      return AsyncResult.isFailure(result) &&
        Option.isNone(result.previousSuccess)
        ? AsyncResult.replacePrevious(result, Option.some(previous))
        : result;
    },
  ).pipe(Atom.setIdleTTL(0));
  return answer;
}

export function worktreePull<A, E, R>(
  connection: RuntimeConnection,
  scope: WorktreeScope,
  surface: readonly unknown[],
  read:
    | Stream.Stream<A, E, R>
    | ((get: Atom.AtomContext) => Stream.Stream<A, E, R>),
  runtime: Atom.AtomRuntime<R | ReadSubscriptions>,
) {
  const atom: Atom.Writable<
    Atom.PullResult<A, E | ConnectionError>,
    void
  > = reactiveRead(
    connection,
    scope,
    surface,
    runtime.pull((get) =>
      Stream.unwrap(
        Effect.gen(function* () {
          const subscriptions = yield* ReadSubscriptions;
          yield* subscriptions.retain({
            ...scope,
            paths: [],
            surface: String(surface[0]),
            settled: AtomRegistry.getResult(get.registry, atom, {
              suspendOnWaiting: true,
            }).pipe(Effect.ignore, Effect.asVoid),
          });
          return typeof read === 'function' ? read(get) : read;
        }),
      ),
    ),
  );
  return atom;
}

function reactiveRead<A extends Atom.Atom<unknown>>(
  connection: RuntimeConnection,
  scope: WorktreeScope,
  surface: readonly unknown[],
  read: A,
): A {
  return read.pipe(
    connection.atoms.withReactivity(
      queryKeys.worktreeReads(connection, scope, surface),
    ),
    Atom.setIdleTTL(0),
  );
}

export function worktreeResource<A, E, R>(
  scope: WorktreeScope,
  surface: string,
  resource: Effect.Effect<Pick<ConfirmedResource<A, E>, 'stream'>, never, R>,
  runtime: Atom.AtomRuntime<R | ReadSubscriptions>,
) {
  const atom: Atom.Atom<
    AsyncResult.AsyncResult<A, E | ConnectionError | Cause.NoSuchElementError>
  > = runtime
    .atom((get) =>
      Stream.unwrap(
        Effect.gen(function* () {
          const subscriptions = yield* ReadSubscriptions;
          yield* subscriptions.retain({
            ...scope,
            paths: [],
            surface,
            settled: AtomRegistry.getResult(get.registry, atom, {
              suspendOnWaiting: true,
            }).pipe(Effect.ignore, Effect.asVoid),
          });
          return (yield* resource).stream;
        }),
      ),
    )
    .pipe(
      Atom.map((result) => AsyncResult.flatMap(result, (answer) => answer)),
      Atom.setIdleTTL(0),
    );
  return atom;
}

export function clientWorktreeRead<A, E>(
  selection: WorktreeSelection,
  surface: readonly unknown[],
  request: (api: PorcelainApi) => Effect.Effect<A, E>,
  accepts: (answer: A) => boolean = () => true,
  options: WorktreeReadOptions = {},
) {
  return worktreeRead(
    selection.connection,
    selection.scope,
    surface,
    requestApi(selection.connection, request).pipe(
      Effect.tap((answer) =>
        currentAnswerEffect(selection.connection, accepts(answer)),
      ),
    ),
    clientRuntime(selection.connection),
    options.paths,
    options.refresh,
  );
}
