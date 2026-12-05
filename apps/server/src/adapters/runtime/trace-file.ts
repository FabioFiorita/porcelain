import { type Duration, DateTime, Effect, Layer, Schedule } from 'effect';
import { openCappedLog } from './capped-log.ts';
import { TraceRecorder } from '../../ports/trace-recorder.ts';
import type { TraceEntry } from '../../runtime/trace-entry.ts';

export type TraceFileOptions = {
  readonly path: string;
  readonly maxBytes: number;
  readonly flushEvery: Duration.Duration;
};

export const traceFileLayer = (options: TraceFileOptions) =>
  Layer.effect(
    TraceRecorder,
    Effect.gen(function* () {
      const file = yield* openCappedLog(options.path, options.maxBytes);
      let pending: string[] = [];
      let pendingBytes = 0;
      let dropped = 0;
      let reportedFailure = false;
      const flush = Effect.gen(function* () {
        if (dropped > 0) {
          pending.push(
            line({
              type: 'log',
              time: DateTime.formatIso(yield* DateTime.now),
              level: 'WARN',
              message: 'Trace records dropped because the writer fell behind',
              annotations: { count: dropped },
            }),
          );
          dropped = 0;
        }
        if (pending.length === 0) return;
        const text = pending.join('');
        pending = [];
        pendingBytes = 0;
        yield* file.append(new TextEncoder().encode(text)).pipe(
          Effect.tap(() =>
            Effect.sync(() => {
              reportedFailure = false;
            }),
          ),
          Effect.catch((error) =>
            Effect.sync(() => {
              if (reportedFailure) return;
              reportedFailure = true;
              process.stderr.write(
                `Porcelain: trace not written to ${options.path}: ${error.message}\n`,
              );
            }),
          ),
        );
      }).pipe(Effect.uninterruptible, Effect.withTracerEnabled(false));
      yield* Effect.addFinalizer(() => flush);
      yield* flush.pipe(
        Effect.repeat(Schedule.spaced(options.flushEvery)),
        Effect.delay(options.flushEvery),
        Effect.forkScoped,
      );
      return {
        record: (entry: TraceEntry) => {
          const text = line(entry);
          const bytes = Buffer.byteLength(text);
          if (pendingBytes + bytes > options.maxBytes) {
            dropped += 1;
            return;
          }
          pending.push(text);
          pendingBytes += bytes;
        },
      };
    }),
  );

function line(entry: TraceEntry) {
  return `${JSON.stringify(entry)}\n`;
}
