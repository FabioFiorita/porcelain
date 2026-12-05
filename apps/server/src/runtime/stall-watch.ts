import { DateTime, type Duration, Effect, Layer } from 'effect';
import {
  EventLoopSampler,
  type EventLoopReading,
} from '../ports/event-loop-sampler.ts';
import { TraceRecorder } from '../ports/trace-recorder.ts';

export type StallWatchOptions = {
  readonly sampleEvery: Duration.Duration;
  readonly thresholdMs: number;
};

const MEBIBYTE = 1024 * 1024;

function stalledFor(reading: EventLoopReading, thresholdMs: number) {
  const delayMs = Math.round(reading.longestDelayMs);
  if (delayMs < thresholdMs || reading.activeMs < delayMs) return undefined;
  return delayMs;
}

export const stallWatchLayer = (options: StallWatchOptions) =>
  Layer.effectDiscard(
    Effect.gen(function* () {
      const sampler = yield* EventLoopSampler;
      const recorder = yield* TraceRecorder;
      const check = Effect.gen(function* () {
        const reading = yield* sampler.sample;
        const durationMs = stalledFor(reading, options.thresholdMs);
        if (durationMs === undefined) return;
        const time = DateTime.formatIso(yield* DateTime.now);
        recorder.record({
          type: 'stall',
          time,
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
      yield* Effect.sleep(options.sampleEvery).pipe(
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
