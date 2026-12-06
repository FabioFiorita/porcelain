import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { expect, it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { printTraceSummary } from './trace-summary.ts';

function span(
  time: string,
  name: string,
  durationMs: number,
  outcome = 'success',
) {
  return JSON.stringify({
    type: 'span',
    time,
    name,
    durationMs,
    outcome,
    traceId: 't',
    spanId: 's',
  });
}

function summarize(files: Record<string, readonly string[]>, sinceMs?: number) {
  return Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const root = yield* fs.makeTempDirectoryScoped({
      directory: temporaryRoot,
    });
    yield* fs.makeDirectory(`${root}/logs`);
    for (const [name, lines] of Object.entries(files))
      yield* fs.writeFileString(
        `${root}/logs/${name}`,
        `${lines.join('\n')}\n`,
      );
    const stdout: string[] = [];
    const stderr: string[] = [];
    const code = yield* printTraceSummary(
      { dataDirectory: root, sinceMs, limit: 10 },
      {
        stdout: (message) => stdout.push(message),
        stderr: (message) => stderr.push(message),
      },
    );
    return {
      code,
      stdout: stdout.join('').replace(root, '<data>'),
      stderr: stderr.join('').replace(root, '<data>'),
    };
  }).pipe(Effect.provide(NodeServices.layer));
}

it.effect(
  'summarizes spans, stalls and warnings across the current and previous file',
  () =>
    Effect.gen(function* () {
      const result = yield* summarize({
        'server.trace.ndjson.1': [
          span('2026-12-05T10:00:00.000Z', 'request:/api/changes', 120),
          span(
            '2026-12-05T10:01:00.000Z',
            'request:/api/changes',
            2400,
            'failure',
          ),
        ],
        'server.trace.ndjson': [
          span('2026-12-05T10:02:00.000Z', 'job:heartbeat', 1),
          'not json',
          JSON.stringify({
            type: 'stall',
            time: '2026-12-05T10:02:30.000Z',
            durationMs: 3200,
            utilization: 0.4,
            cpuMs: 3100,
            rssMb: 210,
            heapUsedMb: 90,
          }),
          JSON.stringify({
            type: 'log',
            time: '2026-12-05T10:03:00.000Z',
            level: 'WARN',
            message: 'Retiring live update connection',
          }),
        ],
      });
      expect(result.code).toBe(0);
      expect(result.stdout).toBe(
        [
          'Trace: <data>/logs/server.trace.ndjson',
          '3 spans, 1 stall from 2026-12-05T10:00:00.000Z to 2026-12-05T10:03:00.000Z (3.0 min).',
          'Skipped 1 unreadable line.',
          '',
          'Event-loop stalls',
          '  time                      stalled  busy   cpu    rss  heap',
          '  2026-12-05T10:02:30.000Z     3.2s   40%  3.1s  210MB  90MB',
          '',
          'Spans, most total time first (every request; other spans only when 50ms or slower)',
          '  span                  count  total    p50   p90   max  failed  interrupted',
          '  request:/api/changes      2   2.5s  120ms  2.4s  2.4s       1            0',
          '  job:heartbeat             1    1ms    1ms   1ms   1ms       0            0',
          '',
          'Warnings and errors',
          '  message                          level  count                      last',
          '  Retiring live update connection   WARN      1  2026-12-05T10:03:00.000Z',
          '',
        ].join('\n'),
      );
    }),
);

it.effect('counts only records inside the window', () =>
  Effect.gen(function* () {
    const result = yield* summarize(
      {
        'server.trace.ndjson': [
          span('2026-12-05T10:00:00.000Z', 'request:/old', 5),
          span('2026-12-05T11:00:00.000Z', 'request:/new', 5),
        ],
      },
      Date.parse('2026-12-05T10:30:00.000Z'),
    );
    expect(result.stdout).toContain('request:/new');
    expect(result.stdout).not.toContain('request:/old');
  }),
);

it.effect('fails with the expected path when no trace exists yet', () =>
  Effect.gen(function* () {
    const result = yield* summarize({});
    expect(result).toEqual({
      code: 1,
      stdout: '',
      stderr: 'No trace file at <data>/logs/server.trace.ndjson\n',
    });
  }),
);
