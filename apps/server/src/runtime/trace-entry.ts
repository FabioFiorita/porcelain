import { Schema } from 'effect';

const fields = Schema.Record(Schema.String, Schema.Unknown);

const traceSpanSchema = Schema.Struct({
  type: Schema.Literal('span'),
  time: Schema.String,
  name: Schema.String,
  durationMs: Schema.Finite,
  outcome: Schema.Literals(['success', 'failure', 'interrupted']),
  traceId: Schema.String,
  spanId: Schema.String,
  parentSpanId: Schema.optional(Schema.String),
  error: Schema.optional(Schema.String),
  attributes: Schema.optional(fields),
  events: Schema.optional(
    Schema.Array(
      Schema.Struct({
        name: Schema.String,
        time: Schema.String,
        attributes: Schema.optional(fields),
      }),
    ),
  ),
});

const traceLogSchema = Schema.Struct({
  type: Schema.Literal('log'),
  time: Schema.String,
  level: Schema.String,
  message: Schema.String,
  annotations: Schema.optional(fields),
  spanId: Schema.optional(Schema.String),
});

export const traceStallSchema = Schema.Struct({
  type: Schema.Literal('stall'),
  time: Schema.String,
  durationMs: Schema.Finite,
  utilization: Schema.Finite,
  cpuMs: Schema.Finite,
  rssMb: Schema.Finite,
  heapUsedMb: Schema.Finite,
});

export const traceEntrySchema = Schema.Union([
  traceSpanSchema,
  traceLogSchema,
  traceStallSchema,
]);

export type TraceSpan = typeof traceSpanSchema.Type;
export type TraceLog = typeof traceLogSchema.Type;
export type TraceStall = typeof traceStallSchema.Type;
export type TraceEntry = typeof traceEntrySchema.Type;

export const TRACE_DIRECTORY = 'logs';
export const TRACE_FILE = 'server.trace.ndjson';
