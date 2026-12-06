import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { expect, it } from '@effect/vitest';
import {
  Context,
  Duration,
  Effect,
  Exit,
  FileSystem,
  Layer,
  Schema,
  Scope,
} from 'effect';
import { traceStallSchema } from '../../runtime/trace-entry.ts';
import { TraceRecorder } from '../../ports/trace-recorder.ts';
import { traceFileLayer } from './trace-file.ts';

const decodeStall = Schema.decodeUnknownSync(
  Schema.fromJsonString(traceStallSchema),
);

function stall(time: string) {
  return {
    type: 'stall' as const,
    time,
    durationMs: 1500,
    utilization: 0.9,
    cpuMs: 1400,
    rssMb: 120,
    heapUsedMb: 60,
  };
}

const openTrace = Effect.fn('openTrace')(function* (
  path: string,
  maxBytes: number,
) {
  const scope = yield* Scope.make();
  const context = yield* Layer.buildWithScope(
    traceFileLayer({
      path,
      maxBytes,
      flushEvery: Duration.hours(1),
    }),
    scope,
  );
  return { recorder: Context.get(context, TraceRecorder), scope };
});

it.effect('writes recorded entries as NDJSON when the server closes', () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const root = yield* fs.makeTempDirectoryScoped({
      directory: temporaryRoot,
    });
    const path = `${root}/logs/server.trace.ndjson`;
    const trace = yield* openTrace(path, 1024 * 1024);
    trace.recorder.record(stall('2026-12-05T10:00:00.000Z'));
    trace.recorder.record(stall('2026-12-05T10:00:10.000Z'));
    expect(yield* fs.exists(path)).toBe(false);
    yield* Scope.close(trace.scope, Exit.void);
    const lines = (yield* fs.readFileString(path)).trimEnd().split('\n');
    expect(lines.map((line) => decodeStall(line).time)).toEqual([
      '2026-12-05T10:00:00.000Z',
      '2026-12-05T10:00:10.000Z',
    ]);
    expect((yield* fs.stat(path)).mode & 0o777).toBe(0o600);
  }).pipe(Effect.provide(NodeServices.layer)),
);
