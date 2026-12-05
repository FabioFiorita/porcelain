import { DateTime, Duration, Effect, Layer } from 'effect';
import { EventLoopSampler } from '../ports/event-loop-sampler.ts';
import { TraceRecorder } from '../ports/trace-recorder.ts';

export type StallWatchOptions = {
  readonly tickEvery: Duration.Duration;
  readonly sampleEvery: Duration.Duration;
  readonly thresholdMs: number;
};

const MEBIBYTE = 1024 * 1024;

export const stallWatchLayer = (options: StallWatchOptions) =>
  Layer.effectDiscard(
    Effect.gen(function* () {
      const sampler = yield* EventLoopSampler;
      const recorder = yield* TraceRecorder;
      const tickMs = Duration.toMillis(options.tickEvery);
      let longestLateMs = 0;
      let expected = (yield* sampler.elapsedMs) + tickMs;
      const observeLateness = Effect.gen(function* () {
        const now = yield* sampler.elapsedMs;
        longestLateMs = Math.max(longestLateMs, now - expected);
        return now;
      });
      const ticks = Effect.forever(
        Effect.gen(function* () {
          yield* Effect.sleep(options.tickEvery);
          expected = (yield* observeLateness) + tickMs;
        }),
      );
      const takeLongestLateness = Effect.gen(function* () {
        expected = Math.max(expected, yield* observeLateness);
        const longest = Math.round(longestLateMs);
        longestLateMs = 0;
        return longest;
      });
      const check = Effect.gen(function* () {
        const durationMs = yield* takeLongestLateness;
        const reading = yield* sampler.sample;
        if (durationMs < options.thresholdMs || reading.activeMs < durationMs)
          return;
        recorder.record({
          type: 'stall',
          time: DateTime.formatIso(yield* DateTime.now),
          durationMs,
          utilization: Math.round(reading.utilization * 100) / 100,
          cpuMs: Math.round(reading.cpuMs),
          rssMb: Math.round(reading.rssBytes / MEBIBYTE),
          heapUsedMb: Math.round(reading.heapUsedBytes / MEBIBYTE),
        });
        yield* Effect.logWarning('Server event loop stalled').pipe(
          Effect.annotateLogs({ durationMs }),
        );
      });
      yield* ticks.pipe(Effect.withTracerEnabled(false), Effect.forkScoped);
      yield* Effect.sleep(options.sampleEvery).pipe(
        Effect.andThen(takeLongestLateness),
        Effect.andThen(sampler.sample),
        Effect.andThen(
          Effect.forever(
            Effect.sleep(options.sampleEvery).pipe(Effect.andThen(check)),
          ),
        ),
        Effect.withTracerEnabled(false),
        Effect.forkScoped,
      );
    }),
  );
