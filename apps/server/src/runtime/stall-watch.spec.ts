import { expect, it } from '@effect/vitest';
import { Duration, Effect, Layer } from 'effect';
import { TestClock } from 'effect/testing';
import {
  EventLoopSampler,
  type EventLoopReading,
} from '../ports/event-loop-sampler.ts';
import { TraceRecorder } from '../ports/trace-recorder.ts';
import type { TraceEntry } from './trace-entry.ts';
import { stallWatchLayer } from './stall-watch.ts';

const quiet: EventLoopReading = {
  longestDelayMs: 5,
  activeMs: 200,
  utilization: 0.02,
  cpuMs: 150,
  rssBytes: 100 * 1024 * 1024,
  heapUsedBytes: 40 * 1024 * 1024,
};

function watching(readings: readonly EventLoopReading[]) {
  const recorded: TraceEntry[] = [];
  const queue = [...readings];
  const layer = stallWatchLayer({
    sampleEvery: Duration.seconds(10),
    thresholdMs: 1000,
  }).pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(EventLoopSampler, {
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
  return { recorded, layer };
}

it.effect(
  'records a long block but not the startup sample, a short delay or sleep',
  () =>
    Effect.gen(function* () {
      const blocked = {
        ...quiet,
        longestDelayMs: 2500,
        activeMs: 2600,
        utilization: 0.27,
      };
      const { recorded, layer } = watching([
        blocked,
        { ...quiet, longestDelayMs: 600, activeMs: 700 },
        { ...quiet, longestDelayMs: 90_000, activeMs: 50 },
        blocked,
      ]);
      yield* Layer.build(layer);
      yield* TestClock.adjust(Duration.seconds(40));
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
