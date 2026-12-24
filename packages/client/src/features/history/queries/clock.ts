import { Clock, Effect, Schedule, Stream } from 'effect';
import type { Duration } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';

const clockEvery = (interval: Duration.Input) =>
  Atom.make(
    Stream.fromEffect(Clock.currentTimeMillis).pipe(
      Stream.repeat(Schedule.spaced(interval)),
    ),
  ).pipe(
    Atom.setIdleTTL(0),
    Atom.map(
      AsyncResult.getOrElse(() => Effect.runSync(Clock.currentTimeMillis)),
    ),
    Atom.setIdleTTL(0),
  );

export const minuteClock = clockEvery('1 minute');
export const secondClock = clockEvery('1 second');
