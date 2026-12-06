import { Effect, TxRef, TxSemaphore } from 'effect';

export type LaneMode = 'read' | 'write';
type Queued = { readonly ticket: number; readonly mode: LaneMode };

export function makeLaneAdmission(capacity: number) {
  return Effect.gen(function* () {
    const permits = yield* TxSemaphore.make(capacity);
    const queue = yield* TxRef.make<readonly Queued[]>([]);
    const sequence = yield* TxRef.make(0);
    return { capacity, permits, queue, sequence };
  });
}

type LaneAdmission = Effect.Success<ReturnType<typeof makeLaneAdmission>>;

export function withLaneAdmission<A, E, R>(
  lane: LaneAdmission,
  mode: LaneMode,
  work: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> {
  const needed = mode === 'read' ? 1 : lane.capacity;
  return Effect.uninterruptibleMask((restore) =>
    Effect.acquireUseRelease(
      Effect.gen(function* () {
        const ticket = yield* TxRef.modify(lane.sequence, (value) => [
          value,
          value + 1,
        ]);
        yield* TxRef.update(lane.queue, (queue) => [
          ...queue,
          { ticket, mode },
        ]);
        return ticket;
      }).pipe(Effect.tx),
      (ticket) => {
        const admit = Effect.gen(function* () {
          const earlier = (yield* TxRef.get(lane.queue)).filter(
            (queued) => queued.ticket < ticket,
          );
          const blocked =
            mode === 'read'
              ? earlier.some((queued) => queued.mode === 'write')
              : earlier.length > 0;
          if (blocked) return yield* Effect.txRetry;
          yield* TxSemaphore.acquireN(lane.permits, needed);
        }).pipe(Effect.tx);
        return Effect.acquireUseRelease(
          restore(admit),
          () => restore(work),
          () => TxSemaphore.releaseN(lane.permits, needed),
        );
      },
      (ticket) =>
        TxRef.update(lane.queue, (queue) =>
          queue.filter((queued) => queued.ticket !== ticket),
        ).pipe(Effect.tx),
    ),
  );
}
