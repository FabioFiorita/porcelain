import { Context, type Effect } from 'effect';

export type EventLoopReading = {
  readonly activeMs: number;
  readonly utilization: number;
  readonly cpuMs: number;
  readonly rssBytes: number;
  readonly heapUsedBytes: number;
};

export interface EventLoopSampler {
  readonly elapsedMs: Effect.Effect<number>;
  readonly sample: Effect.Effect<EventLoopReading>;
}

export const EventLoopSampler = Context.Service<
  '@porcelain/server/EventLoopSampler',
  EventLoopSampler
>('@porcelain/server/EventLoopSampler');
