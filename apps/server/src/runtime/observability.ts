import {
  Cause,
  Context,
  DateTime,
  Effect,
  Exit,
  Formatter,
  Layer,
  Logger,
  Metric,
  Option,
  Tracer,
} from 'effect';
import { TraceRecorder } from '../ports/trace-recorder.ts';
import { redactedFields, redactedLogValue } from './log-fields.ts';
import type { TraceSpan } from './trace-entry.ts';

type Operation =
  | { readonly kind: 'request'; readonly name: string; readonly method: string }
  | { readonly kind: 'job'; readonly name: string };

const REQUEST_ATTRIBUTE = 'porcelain.request';
const OUTCOME_ATTRIBUTE = 'porcelain.outcome';
const SLOW_SPAN_NANOS = 50_000_000n;
const RECORDED_LOG_LEVELS = new Set(['WARN', 'ERROR', 'FATAL']);
const SPAN_BOOKKEEPING = new Set([
  'kind',
  'name',
  'service',
  REQUEST_ATTRIBUTE,
  OUTCOME_ATTRIBUTE,
]);

const operations = Metric.counter('porcelain.operations', {
  description:
    'Completed server operations, including failures and interruption',
  incremental: true,
});
const elapsed = Metric.timer('porcelain.operation.duration', {
  description: 'Time spent executing server operations',
});

function isoTime(nanos: bigint) {
  return DateTime.formatIso(DateTime.makeUnsafe(Number(nanos / 1_000_000n)));
}

function presentFields(fields: Iterable<readonly [string, unknown]>) {
  const entries = [...fields];
  return entries.length === 0
    ? undefined
    : redactedFields(Object.fromEntries(entries));
}

function spanEntry(
  span: Tracer.NativeSpan,
  startTime: bigint,
  endTime: bigint,
  exit: Exit.Exit<unknown, unknown>,
): TraceSpan | undefined {
  const outcome = Exit.isSuccess(exit)
    ? span.attributes.get(OUTCOME_ATTRIBUTE) === 'failure'
      ? 'failure'
      : 'success'
    : Cause.hasInterruptsOnly(exit.cause)
      ? 'interrupted'
      : 'failure';
  const request = span.attributes.has(REQUEST_ATTRIBUTE);
  if (!request && endTime - startTime < SLOW_SPAN_NANOS) return undefined;
  const failure = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined;
  const parentSpanId = Option.getOrUndefined(span.parent)?.spanId;
  const attributes = presentFields(
    [...span.attributes].filter(([key]) => !SPAN_BOOKKEEPING.has(key)),
  );
  const events = span.events.map(([name, time, fields]) => {
    const eventAttributes = presentFields(Object.entries(fields));
    return {
      name,
      time: isoTime(time),
      ...(eventAttributes === undefined ? {} : { attributes: eventAttributes }),
    };
  });
  return {
    type: 'span',
    time: isoTime(endTime),
    name: span.name,
    durationMs: Number(endTime - startTime) / 1_000_000,
    outcome,
    traceId: span.traceId,
    spanId: span.spanId,
    ...(parentSpanId === undefined ? {} : { parentSpanId }),
    ...(outcome === 'failure' && failure !== undefined
      ? {
          error: failure instanceof Error ? failure.name : typeof failure,
        }
      : {}),
    ...(attributes === undefined ? {} : { attributes }),
    ...(events.length === 0 ? {} : { events }),
  };
}

class RecordedSpan extends Tracer.NativeSpan {
  readonly recorder: TraceRecorder;

  constructor(
    options: ConstructorParameters<typeof Tracer.NativeSpan>[0],
    recorder: TraceRecorder,
  ) {
    super(options);
    this.recorder = recorder;
  }

  override end(endTime: bigint, exit: Exit.Exit<unknown, unknown>): void {
    if (this.status._tag === 'Ended') return;
    const startTime = this.status.startTime;
    super.end(endTime, exit);
    if (!this.sampled) return;
    const entry = spanEntry(this, startTime, endTime, exit);
    if (entry) this.recorder.record(entry);
  }
}

function recordingTracer(recorder: TraceRecorder): Tracer.Tracer {
  return Tracer.make({
    span: (options) => new RecordedSpan(options, recorder),
  });
}

function messageText(message: unknown) {
  return typeof message === 'string' ? message : JSON.stringify(message);
}

function recordingLogger(recorder: TraceRecorder) {
  return Logger.map(Logger.formatStructured, (entry) => {
    if (!RECORDED_LOG_LEVELS.has(entry.level)) return;
    const annotations = presentFields(Object.entries(entry.annotations));
    recorder.record({
      type: 'log',
      time: entry.timestamp,
      level: entry.level,
      message: String(redactedLogValue(messageText(entry.message))),
      ...(annotations === undefined ? {} : { annotations }),
    });
  });
}

const nativeReferences = Layer.unwrap(
  Effect.gen(function* () {
    const recorder = yield* TraceRecorder;
    return Layer.mergeAll(
      Logger.layer([
        Logger.withConsoleError(
          Logger.map(Logger.formatStructured, (entry) =>
            Formatter.formatJson(redactedLogValue(entry)),
          ),
        ),
        recordingLogger(recorder),
        Logger.tracerLogger,
      ]),
      Layer.sync(Metric.MetricRegistry, () => new Map()),
      Layer.succeed(Tracer.Tracer, recordingTracer(recorder)),
    );
  }),
);

export class Observability extends Context.Service<
  Observability,
  {
    readonly measure: <A, E, R>(
      operation: Operation,
      effect: Effect.Effect<A, E, R>,
      outcome?: (value: A) => 'success' | 'failure',
    ) => Effect.Effect<A, E, R>;
    readonly snapshot: Effect.Effect<ReadonlyArray<Metric.Metric.Snapshot>>;
  }
>()('@porcelain/server/Observability') {
  static readonly layer = Layer.effect(
    Observability,
    Effect.gen(function* () {
      const registry = yield* Metric.MetricRegistry;
      const tracer = yield* Tracer.Tracer;
      const loggers = yield* Logger.CurrentLoggers;
      return {
        measure: <A, E, R>(
          operation: Operation,
          effect: Effect.Effect<A, E, R>,
          outcome?: (value: A) => 'success' | 'failure',
        ): Effect.Effect<A, E, R> => {
          const attributes = { ...operation, service: 'porcelain' };
          return effect.pipe(
            Effect.tap((value) =>
              outcome?.(value) === 'failure'
                ? Effect.annotateCurrentSpan(OUTCOME_ATTRIBUTE, 'failure')
                : Effect.void,
            ),
            Effect.onExit((exit) =>
              Metric.update(
                operations.pipe(
                  Metric.withAttributes({
                    ...attributes,
                    outcome: Exit.isSuccess(exit)
                      ? (outcome?.(exit.value) ?? 'success')
                      : Cause.hasInterruptsOnly(exit.cause)
                        ? 'interrupted'
                        : 'failure',
                  }),
                ),
                1,
              ),
            ),
            Effect.trackDuration(
              elapsed.pipe(Metric.withAttributes(attributes)),
            ),
            Effect.withSpan(`${operation.kind}:${operation.name}`, {
              attributes:
                operation.kind === 'request'
                  ? { ...attributes, [REQUEST_ATTRIBUTE]: true }
                  : attributes,
            }),
            Effect.provideService(Metric.MetricRegistry, registry),
            Effect.provideService(Tracer.Tracer, tracer),
            Effect.provideService(Logger.CurrentLoggers, loggers),
          );
        },
        snapshot: Metric.snapshot.pipe(
          Effect.provideService(Metric.MetricRegistry, registry),
        ),
      };
    }),
  ).pipe(Layer.provideMerge(nativeReferences));
}
