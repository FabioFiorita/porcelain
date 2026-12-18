import {
  OperationStore,
  type Receipt,
  type Operation,
  type OperationState,
} from '../ports/operation-store.ts';
import { Effect, Layer, Option, Stream, SubscriptionRef } from 'effect';
import { AtomRef } from 'effect/reactivity';
import { currentContextEffect } from '../../../shared/api/stale-answer.ts';

export function isTerminal(receipt: Receipt) {
  return receipt.state !== 'running';
}
export const operationKey = (
  scope: { projectId: string; worktreeId: string },
  action: string,
) => JSON.stringify([scope.projectId, scope.worktreeId, action]);

export const operationStoreLayer = Layer.effect(
  OperationStore,
  Effect.gen(function* () {
    const changed = yield* SubscriptionRef.make(0);
    const state = AtomRef.make<OperationState>({
      operations: new Map(),
      closed: false,
    });
    const publish = Effect.fn('OperationStore.publish')(
      function* (next: OperationState) {
        state.set(next);
        yield* SubscriptionRef.update(changed, (revision) => revision + 1);
      },
      (effect) => Effect.uninterruptible(effect),
    );
    yield* Effect.addFinalizer(() =>
      publish({ operations: new Map(), closed: true }),
    );
    const put = Effect.fn('OperationStore.put')(function* (
      key: string,
      operation: Operation | null,
    ) {
      if (state.value.closed) return yield* Effect.interrupt;
      const operations = new Map(state.value.operations);
      if (operation) operations.set(key, operation);
      else operations.delete(key);
      yield* publish({ ...state.value, operations });
    });
    return {
      state,
      set: put,
      clear: Effect.fn('OperationStore.clear')(function* (
        key: string,
        missingRequestId?: string,
      ) {
        const current = state.value.operations.get(key);
        if (
          !current ||
          (current.receipt
            ? !isTerminal(current.receipt)
            : current.requestId !== missingRequestId)
        )
          return false;
        yield* put(key, null);
        return true;
      }),
      accept: Effect.fn('OperationStore.accept')(function* (receipt: Receipt) {
        const key = operationKey(receipt, receipt.action);
        const current = state.value.operations.get(key);
        if (
          !current ||
          current.requestId !== receipt.requestId ||
          (current.receipt && isTerminal(current.receipt))
        )
          return false;
        yield* put(key, { ...current, receipt });
        return true;
      }),
      wait: Effect.fn('OperationStore.wait')(function* (
        key: string,
        requestId: string,
      ) {
        const result = yield* SubscriptionRef.changes(changed).pipe(
          Stream.mapEffect(() =>
            Effect.gen(function* () {
              const current = state.value.operations.get(key);
              yield* currentContextEffect(
                !state.value.closed && current?.requestId === requestId,
              );
              return current?.receipt && isTerminal(current.receipt)
                ? Option.some(current.receipt)
                : Option.none();
            }),
          ),
          Stream.filter(Option.isSome),
          Stream.map((receipt) => receipt.value),
          Stream.runHead,
        );
        return yield* Option.match(result, {
          onSome: Effect.succeed,
          onNone: () =>
            currentContextEffect(false).pipe(Effect.andThen(Effect.never)),
        });
      }),
    };
  }),
);
