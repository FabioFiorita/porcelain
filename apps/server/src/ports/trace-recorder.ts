import { Context } from 'effect';
import type { TraceEntry } from '../runtime/trace-entry.ts';

export interface TraceRecorder {
  record(entry: TraceEntry): void;
}

export const TraceRecorder = Context.Service<
  '@porcelain/server/TraceRecorder',
  TraceRecorder
>('@porcelain/server/TraceRecorder');
