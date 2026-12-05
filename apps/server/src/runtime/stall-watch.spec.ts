import { expect, it } from '@effect/vitest';
import { Clock, Duration, Effect, Layer } from 'effect';
import { TestClock } from 'effect/testing';
import {
  EventLoopSampler,
  type EventLoopReading,
} from '../ports/event-loop-sampler.ts';
import { TraceRecorder } from '../ports/trace-recorder.ts';
import type { TraceEntry } from './trace-entry.ts';
import { stallWatchLayer } from './stall-watch.ts';

const quiet: EventLoopReading = {
  activeMs: 200,
  utilization: 0.02,
  cpuMs: 150,
  rssBytes: 100 * 1024 * 1024,
  heapUsedBytes: 40 * 1024 * 1024,
};

function watching(readings: readonly EventLoopReading[]) {
  const recorded: TraceEntry[] = [];
  const queue = [...readings];
  const loop = { blockedMs: 0 };
  const layer = stallWatchLayer({
    tickEvery: Duration.millis(250),
    sampleEvery: Duration.seconds(10),
    thresholdMs: 750,
  }).pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(EventLoopSampler, {
          elapsedMs: Clock.currentTimeMillis.pipe(
            Effect.map((now) => now + loop.blockedMs),
          ),
          sample: Effect.sync(() => queue.shift() ?? quiet),
        }),
        Layer.succeed(TraceRecorder, {
          record: (entry) => {
            recorded.push(entry);
          },
        }),
      ),
    ),
  );
  const block = (ms: number) =>
    Effect.sync(() => {
      loop.blockedMs += ms;
    });
  return { recorded, layer, block };
}

it.effect(
  'records a long block, not one during startup, a short delay or a sleep',
  () =>
    Effect.gen(function* () {
      const busy = { ...quiet, activeMs: 2600, utilization: 0.27 };
      const { recorded, layer, block } = watching([
        busy,
        busy,
        { ...quiet, activeMs: 50 },
        busy,
      ]);
      yield* Layer.build(layer);
      yield* TestClock.adjust(Duration.seconds(5));
      yield* block(2500);
      yield* TestClock.adjust(Duration.seconds(10));
      yield* block(600);
      yield* TestClock.adjust(Duration.seconds(10));
      yield* block(90_000);
      yield* TestClock.adjust(Duration.seconds(10));
      yield* block(2500);
      yield* TestClock.adjust(Duration.seconds(5));
      expect(recorded).toEqual([
        {
          type: 'stall',
          time: '1970-01-01T00:00:40.000Z',
          durationMs: 2500,
          utilization: 0.27,
          cpuMs: 150,
          rssMb: 100,
          heapUsedMb: 40,
        },
      ]);
    }),
);
