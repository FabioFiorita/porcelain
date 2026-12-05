import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { Effect, Layer } from 'effect';
import { EventLoopSampler } from '../../ports/event-loop-sampler.ts';

const RESOLUTION_MS = 20;

export const nodeEventLoopSamplerLayer = Layer.effect(
  EventLoopSampler,
  Effect.gen(function* () {
    const histogram = yield* Effect.acquireRelease(
      Effect.sync(() => {
        const created = monitorEventLoopDelay({ resolution: RESOLUTION_MS });
        created.enable();
        return created;
      }),
      (created) => Effect.sync(() => created.disable()),
    );
    let utilization = performance.eventLoopUtilization();
    let usage = process.cpuUsage();
    return {
      sample: Effect.sync(() => {
        const nextUtilization = performance.eventLoopUtilization();
        const loop = performance.eventLoopUtilization(
          nextUtilization,
          utilization,
        );
        const cpu = process.cpuUsage(usage);
        const memory = process.memoryUsage();
        const longestDelayMs = Math.max(
          0,
          histogram.max / 1_000_000 - RESOLUTION_MS,
        );
        histogram.reset();
        utilization = nextUtilization;
        usage = process.cpuUsage();
        return {
          longestDelayMs,
          activeMs: loop.active,
          utilization: loop.utilization,
          cpuMs: (cpu.user + cpu.system) / 1000,
          rssBytes: memory.rss,
          heapUsedBytes: memory.heapUsed,
        };
      }),
    };
  }),
);
