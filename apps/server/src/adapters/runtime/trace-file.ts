import {
  type Duration,
  DateTime,
  Effect,
  FileSystem,
  Layer,
  Path,
  Schedule,
} from 'effect';
import { TraceRecorder } from '../../ports/trace-recorder.ts';
import type { TraceEntry } from '../../runtime/trace-entry.ts';

export type TraceFileOptions = {
  readonly path: string;
  readonly maxBytes: number;
  readonly maxFiles: number;
  readonly flushEvery: Duration.Duration;
};

export function rotatedTracePaths(path: string, maxFiles: number) {
  return Array.from({ length: maxFiles }, (_, index) =>
    index === 0 ? path : `${path}.${index}`,
  );
}

export const traceFileLayer = (options: TraceFileOptions) =>
  Layer.effect(
    TraceRecorder,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const pathApi = yield* Path.Path;
      const paths = rotatedTracePaths(options.path, options.maxFiles);
      let pending: string[] = [];
      let pendingBytes = 0;
      let dropped = 0;
      let size: number | undefined;
      let reportedFailure = false;
      const rotate = Effect.gen(function* () {
        for (let index = paths.length - 1; index > 0; index -= 1) {
          const from = paths[index - 1];
          const to = paths[index];
          if (from === undefined || to === undefined) continue;
          if (yield* fs.exists(from)) yield* fs.rename(from, to);
        }
      });
      const append = Effect.fn('TraceFile.append')(function* (text: string) {
        const bytes = Buffer.byteLength(text);
        if (size === undefined) {
          yield* fs.makeDirectory(pathApi.dirname(options.path), {
            recursive: true,
            mode: 0o700,
          });
          size = yield* fs.stat(options.path).pipe(
            Effect.map((file) => Number(file.size)),
            Effect.orElseSucceed(() => 0),
          );
        }
        if (size > 0 && size + bytes > options.maxBytes) {
          yield* rotate;
          size = 0;
        }
        yield* fs.writeFileString(options.path, text, {
          flag: 'a',
          mode: 0o600,
        });
        size += bytes;
      });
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
        yield* append(text).pipe(
          Effect.tap(() =>
            Effect.sync(() => {
              reportedFailure = false;
            }),
          ),
          Effect.catch((error) =>
            Effect.sync(() => {
              size = undefined;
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
