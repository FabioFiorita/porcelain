import { performance } from 'node:perf_hooks';
import { Effect, Layer } from 'effect';
import { EventLoopSampler } from '../../ports/event-loop-sampler.ts';

export const nodeEventLoopSamplerLayer = Layer.effect(
  EventLoopSampler,
  Effect.sync(() => {
    let utilization = performance.eventLoopUtilization();
    let usage = process.cpuUsage();
    return {
      elapsedMs: Effect.sync(() => performance.now()),
      sample: Effect.sync(() => {
        const nextUtilization = performance.eventLoopUtilization();
        const loop = performance.eventLoopUtilization(
          nextUtilization,
          utilization,
        );
        const cpu = process.cpuUsage(usage);
        const memory = process.memoryUsage();
        utilization = nextUtilization;
        usage = process.cpuUsage();
        return {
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
