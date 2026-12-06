import { Effect, TxRef, TxSemaphore } from 'effect';

type LaneMode = 'read' | 'write';
type LaneTicket = { readonly number: number; readonly mode: LaneMode };

export function makeLaneAdmission(capacity: number) {
  return Effect.gen(function* () {
    const permits = yield* TxSemaphore.make(capacity);
    const tickets = yield* TxRef.make<readonly LaneTicket[]>([]);
    const sequence = yield* TxRef.make(0);
    return { capacity, permits, tickets, sequence };
  });
}

type LaneAdmission = Effect.Success<ReturnType<typeof makeLaneAdmission>>;

export function withLaneAdmission<A, E, R>(
  lane: LaneAdmission,
  mode: LaneMode,
  work: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> {
  const permits = mode === 'read' ? 1 : lane.capacity;
  return Effect.uninterruptibleMask((restore) =>
    Effect.acquireUseRelease(
      Effect.gen(function* () {
        const number = yield* TxRef.modify(lane.sequence, (value) => [
          value,
          value + 1,
        ]);
        yield* TxRef.update(lane.tickets, (tickets) => [
          ...tickets,
          { number, mode },
        ]);
        return number;
      }).pipe(Effect.tx),
      (number) => {
        const admit = Effect.gen(function* () {
          const earlier = (yield* TxRef.get(lane.tickets)).filter(
            (ticket) => ticket.number < number,
          );
          const blocked =
            mode === 'read'
              ? earlier.some((ticket) => ticket.mode === 'write')
              : earlier.length > 0;
          if (blocked) return yield* Effect.txRetry;
          yield* TxSemaphore.acquireN(lane.permits, permits);
        }).pipe(Effect.tx);
        return Effect.acquireUseRelease(
          restore(admit),
          () => restore(work),
          () => TxSemaphore.releaseN(lane.permits, permits),
        );
      },
      (number) =>
        TxRef.update(lane.tickets, (tickets) =>
          tickets.filter((ticket) => ticket.number !== number),
        ).pipe(Effect.tx),
    ),
  );
}
