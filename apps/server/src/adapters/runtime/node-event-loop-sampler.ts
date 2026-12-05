import { performance } from 'node:perf_hooks';
import { Effect, Layer } from 'effect';
import { EventLoopSampler } from '../../ports/event-loop-sampler.ts';

const TICK_MS = 250;

export const nodeEventLoopSamplerLayer = Layer.effect(
  EventLoopSampler,
  Effect.gen(function* () {
    let longestLateMs = 0;
    let expected = performance.now() + TICK_MS;
    yield* Effect.acquireRelease(
      Effect.sync(() =>
        setInterval(() => {
          const now = performance.now();
          longestLateMs = Math.max(longestLateMs, now - expected);
          expected = now + TICK_MS;
        }, TICK_MS).unref(),
      ),
      (timer) => Effect.sync(() => clearInterval(timer)),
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
        const longestDelayMs = longestLateMs;
        longestLateMs = 0;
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
