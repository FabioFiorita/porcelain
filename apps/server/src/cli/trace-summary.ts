import { join } from 'node:path';
import { DateTime, Effect, FileSystem, Option, Schema } from 'effect';
import { rotatedTracePaths } from '../adapters/runtime/trace-file.ts';
import {
  TRACE_DIRECTORY,
  TRACE_FILE,
  traceEntrySchema,
  type TraceEntry,
  type TraceLog,
  type TraceStall,
} from '../runtime/trace-entry.ts';

export type TraceSummarySettings = {
  readonly dataDirectory: string;
  readonly sinceMs: number | undefined;
  readonly limit: number;
};

type SpanStats = {
  readonly name: string;
  readonly durations: number[];
  failed: number;
  interrupted: number;
};

type LogStats = {
  readonly level: string;
  readonly message: string;
  count: number;
  last: string;
};

const decodeEntry = Schema.decodeUnknownOption(
  Schema.fromJsonString(traceEntrySchema),
);

function summarizeTrace(
  lines: Iterable<string>,
  window: { readonly fromMs: number | undefined },
) {
  const spans = new Map<string, SpanStats>();
  const logs = new Map<string, LogStats>();
  const stalls: TraceStall[] = [];
  let skipped = 0;
  let first: number | undefined;
  let last: number | undefined;
  for (const line of lines) {
    if (line.trim() === '') continue;
    const entry = Option.getOrUndefined(decodeEntry(line));
    const time =
      entry === undefined
        ? undefined
        : Option.getOrUndefined(DateTime.make(entry.time));
    if (entry === undefined || time === undefined) {
      skipped += 1;
      continue;
    }
    const at = DateTime.toEpochMillis(time);
    if (window.fromMs !== undefined && at < window.fromMs) continue;
    first = Math.min(first ?? at, at);
    last = Math.max(last ?? at, at);
    count(entry, spans, logs, stalls);
  }
  return {
    first,
    last,
    skipped,
    stalls: stalls.toSorted((a, b) => a.time.localeCompare(b.time)),
    spans: [...spans.values()]
      .map((stats) => {
        const sorted = stats.durations.toSorted((a, b) => a - b);
        const at = (p: number) => sorted[Math.ceil(p * sorted.length) - 1] ?? 0;
        return {
          name: stats.name,
          count: sorted.length,
          totalMs: sorted.reduce((total, value) => total + value, 0),
          p50Ms: at(0.5),
          p90Ms: at(0.9),
          maxMs: sorted.at(-1) ?? 0,
          failed: stats.failed,
          interrupted: stats.interrupted,
        };
      })
      .toSorted((a, b) => b.totalMs - a.totalMs),
    logs: [...logs.values()].toSorted((a, b) => b.count - a.count),
  };
}

function count(
  entry: TraceEntry,
  spans: Map<string, SpanStats>,
  logs: Map<string, LogStats>,
  stalls: TraceStall[],
) {
  if (entry.type === 'stall') {
    stalls.push(entry);
    return;
  }
  if (entry.type === 'log') {
    countLog(entry, logs);
    return;
  }
  const stats = spans.get(entry.name) ?? {
    name: entry.name,
    durations: [],
    failed: 0,
    interrupted: 0,
  };
  stats.durations.push(entry.durationMs);
  if (entry.outcome === 'failure') stats.failed += 1;
  if (entry.outcome === 'interrupted') stats.interrupted += 1;
  spans.set(entry.name, stats);
}

function countLog(entry: TraceLog, logs: Map<string, LogStats>) {
  if (
    entry.level !== 'WARN' &&
    entry.level !== 'ERROR' &&
    entry.level !== 'FATAL'
  )
    return;
  const key = `${entry.level} ${entry.message}`;
  const stats = logs.get(key) ?? {
    level: entry.level,
    message: entry.message,
    count: 0,
    last: entry.time,
  };
  stats.count += 1;
  if (entry.time > stats.last) stats.last = entry.time;
  logs.set(key, stats);
}

function iso(ms: number) {
  return DateTime.formatIso(DateTime.makeUnsafe(ms));
}

function counted(amount: number, noun: string) {
  return `${amount} ${noun}${amount === 1 ? '' : 's'}`;
}

function duration(ms: number) {
  return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;
}

function table(rows: readonly (readonly string[])[]) {
  const widths = (rows[0] ?? []).map((_, column) =>
    Math.max(...rows.map((row) => row[column]?.length ?? 0)),
  );
  return rows.map((row) =>
    row
      .map((cell, column) =>
        column === 0
          ? cell.padEnd(widths[column] ?? 0)
          : cell.padStart(widths[column] ?? 0),
      )
      .join('  ')
      .trimEnd(),
  );
}

function formatTraceSummary(
  summary: ReturnType<typeof summarizeTrace>,
  limit: number,
) {
  if (summary.first === undefined || summary.last === undefined)
    return 'No trace records in that window.\n';
  const minutes = (summary.last - summary.first) / 60_000;
  const spanCount = summary.spans.reduce(
    (total, span) => total + span.count,
    0,
  );
  const lines = [
    `${counted(spanCount, 'span')}, ${counted(summary.stalls.length, 'stall')} from ${iso(summary.first)} to ${iso(summary.last)} (${minutes.toFixed(1)} min).`,
    ...(summary.skipped > 0
      ? [`Skipped ${counted(summary.skipped, 'unreadable line')}.`]
      : []),
    '',
    'Event-loop stalls',
    ...(summary.stalls.length === 0
      ? ['  none']
      : table([
          ['time', 'stalled', 'busy', 'cpu', 'rss', 'heap'],
          ...summary.stalls
            .slice(-limit)
            .map((stall) => [
              stall.time,
              duration(stall.durationMs),
              `${Math.round(stall.utilization * 100)}%`,
              duration(stall.cpuMs),
              `${stall.rssMb}MB`,
              `${stall.heapUsedMb}MB`,
            ]),
        ]).map((row) => `  ${row}`)),
    '',
    'Spans, most total time first (every request; other spans only when 50ms or slower, or failed)',
    ...table([
      ['span', 'count', 'total', 'p50', 'p90', 'max', 'failed', 'interrupted'],
      ...summary.spans
        .slice(0, limit)
        .map((span) => [
          span.name,
          String(span.count),
          duration(span.totalMs),
          duration(span.p50Ms),
          duration(span.p90Ms),
          duration(span.maxMs),
          String(span.failed),
          String(span.interrupted),
        ]),
    ]).map((row) => `  ${row}`),
    ...(summary.spans.length > limit
      ? [`  ${summary.spans.length - limit} more; use --limit to show them.`]
      : []),
    '',
    'Warnings and errors',
    ...(summary.logs.length === 0
      ? ['  none']
      : table([
          ['message', 'level', 'count', 'last'],
          ...summary.logs
            .slice(0, limit)
            .map((log) => [
              log.message,
              log.level,
              String(log.count),
              log.last,
            ]),
        ]).map((row) => `  ${row}`)),
  ];
  return `${lines.join('\n')}\n`;
}

export const printTraceSummary = Effect.fn('printTraceSummary')(function* (
  settings: TraceSummarySettings,
  output: { stdout: (message: string) => void; stderr: (m: string) => void },
  files: number,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = join(settings.dataDirectory, TRACE_DIRECTORY, TRACE_FILE);
  const contents = yield* Effect.forEach(
    rotatedTracePaths(path, files).toReversed(),
    (file) => fs.readFileString(file).pipe(Effect.option),
  );
  const texts = contents.flatMap((content) => Option.toArray(content));
  if (texts.length === 0) {
    output.stderr(`No trace file at ${path}\n`);
    return 1;
  }
  const summary = summarizeTrace(
    texts.flatMap((text) => text.split('\n')),
    { fromMs: settings.sinceMs },
  );
  output.stdout(
    `Trace: ${path}\n${formatTraceSummary(summary, settings.limit)}`,
  );
  return 0;
});
