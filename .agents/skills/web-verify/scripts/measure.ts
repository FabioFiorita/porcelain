import { createWriteStream } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import type { PageSession } from '../../verify-core/devtools.ts';
import { Schema } from 'effect';

const quietMs = 500;
const quietPollMs = 50;
const settleLimitMs = 30_000;
const blockingFloorMs = 50;

export const networkPresets = {
  none: undefined,
  'slow-4g': {
    latency: 562.5,
    downloadThroughput: (1.6 * 1024 * 1024 * 0.9) / 8,
    uploadThroughput: (750 * 1024 * 0.9) / 8,
  },
} as const;
export type Network = keyof typeof networkPresets;

export function isNetwork(value: string): value is Network {
  return Object.hasOwn(networkPresets, value);
}

export type Conditions = {
  route: string;
  journey: string | null;
  journeyHash: string | null;
  cpu: number;
  network: Network;
  width: number;
  height: number;
  webMode: string;
};

export const conditionKeys = [
  'route',
  'journey',
  'journeyHash',
  'cpu',
  'network',
  'width',
  'height',
  'webMode',
] as const satisfies readonly (keyof Conditions)[];

export type Sample = {
  settledMs: number;
  journeyMs: number;
  longTasks: number;
  blockingMs: number;
  scriptMs: number;
  layoutMs: number;
  styleMs: number;
  layouts: number;
  styleRecalcs: number;
  heapMb: number;
  domNodes: number;
};

export const metricNames = [
  'settledMs',
  'journeyMs',
  'longTasks',
  'blockingMs',
  'scriptMs',
  'layoutMs',
  'styleMs',
  'layouts',
  'styleRecalcs',
  'heapMb',
  'domNodes',
] as const satisfies readonly (keyof Sample)[];

export const metricLabels: Record<keyof Sample, string> = {
  settledMs: 'time until the page and its data requests stop changing (ms)',
  journeyMs: 'journey script time (ms)',
  longTasks: 'long tasks (> 50 ms)',
  blockingMs: 'total blocking time (ms)',
  scriptMs: 'script time (ms)',
  layoutMs: 'layout time (ms)',
  styleMs: 'style recalculation time (ms)',
  layouts: 'layouts',
  styleRecalcs: 'style recalculations',
  heapMb: 'JS heap after GC (MB)',
  domNodes: 'DOM nodes',
};

const observerScript = `(() => {
  const state = { lastChange: performance.now(), longTasks: [] };
  Object.defineProperty(window, '__porcelainProfile', { value: state });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      state.longTasks.push({ start: entry.startTime, duration: entry.duration });
  }).observe({ type: 'longtask', buffered: true });
  const watch = () =>
    new MutationObserver(() => { state.lastChange = performance.now(); })
      .observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  if (document.documentElement) watch();
  else document.addEventListener('readystatechange', watch, { once: true });
})()`;

const evaluatedSchema = Schema.Struct({
  result: Schema.Struct({ value: Schema.optional(Schema.Unknown) }),
});
const observedSchema = Schema.Struct({
  now: Schema.Number,
  lastChange: Schema.Number,
  longTasks: Schema.Array(
    Schema.Struct({ start: Schema.Number, duration: Schema.Number }),
  ),
});
type Observed = typeof observedSchema.Type;

const metricsSchema = Schema.Struct({
  metrics: Schema.Array(
    Schema.Struct({ name: Schema.String, value: Schema.Number }),
  ),
});
const requestSchema = Schema.Struct({ requestId: Schema.String });
const sentSchema = Schema.Struct({
  requestId: Schema.String,
  type: Schema.optional(Schema.String),
});
const awaitedTypes = new Set(['Document', 'Fetch', 'XHR']);

export class MeasuredPage {
  private readonly session: PageSession;
  private readonly inFlight = new Set<string>();
  private lastNetwork = Date.now();

  constructor(session: PageSession) {
    this.session = session;
    const started = (params: unknown) => {
      const sent = Schema.decodeUnknownSync(sentSchema)(params);
      if (sent.type !== undefined && awaitedTypes.has(sent.type))
        this.inFlight.add(sent.requestId);
    };
    const ended = (params: unknown) => {
      this.inFlight.delete(
        Schema.decodeUnknownSync(requestSchema)(params).requestId,
      );
      this.lastNetwork = Date.now();
    };
    session.on('Network.requestWillBeSent', started);
    session.on('Network.loadingFinished', ended);
    session.on('Network.loadingFailed', ended);
  }

  async prepare(conditions: Pick<Conditions, 'cpu' | 'network'>) {
    await this.session.send('Network.enable');
    await this.session.send('Runtime.enable');
    await this.session.send('Page.enable');
    await this.session.send('Performance.enable', { timeDomain: 'timeTicks' });
    await this.session.send('Page.addScriptToEvaluateOnNewDocument', {
      source: observerScript,
    });
    await this.session.send('Emulation.setCPUThrottlingRate', {
      rate: conditions.cpu,
    });
    const network = networkPresets[conditions.network];
    if (network !== undefined)
      await this.session.send('Network.emulateNetworkConditions', {
        offline: false,
        ...network,
      });
  }

  private async inPage(read: () => unknown): Promise<unknown> {
    return Schema.decodeUnknownSync(evaluatedSchema)(
      await this.session.send('Runtime.evaluate', {
        expression: `(${String(read)})()`,
        returnByValue: true,
        awaitPromise: true,
      }),
    ).result.value;
  }

  private async observed(): Promise<Observed> {
    return Schema.decodeUnknownSync(observedSchema)(
      await this.inPage(() => {
        const state: unknown = Reflect.get(globalThis, '__porcelainProfile');
        return { now: performance.now(), ...Object(state) };
      }),
    );
  }

  private async counters(): Promise<Map<string, number>> {
    const { metrics } = Schema.decodeUnknownSync(metricsSchema)(
      await this.session.send('Performance.getMetrics'),
    );
    return new Map(metrics.map(({ name, value }) => [name, value]));
  }

  private async quiet(): Promise<Observed | undefined> {
    const deadline = Date.now() + settleLimitMs;
    while (Date.now() < deadline) {
      const now = await this.observed();
      const idle =
        this.inFlight.size === 0 && Date.now() - this.lastNetwork >= quietMs;
      if (idle && now.now - now.lastChange >= quietMs) return now;
      await sleep(quietPollMs);
    }
    return undefined;
  }

  async settle(): Promise<string | undefined> {
    if ((await this.quiet()) !== undefined) return undefined;
    return this.unsettled();
  }

  async unsettled(): Promise<string> {
    const now = await this.observed();
    return `${this.inFlight.size} requests in flight, last DOM change ${Math.round(now.now - now.lastChange)} ms ago`;
  }

  async beginLoad(): Promise<Omit<Region, 'journeyMs'>> {
    return { before: await this.counters(), start: 0 };
  }

  async beginRegion(): Promise<Omit<Region, 'journeyMs'>> {
    const before = await this.counters();
    return { before, start: (await this.observed()).now };
  }

  async endRegion(region: Region): Promise<Sample | undefined> {
    const settled = await this.quiet();
    if (settled === undefined) return undefined;
    await this.session.send('HeapProfiler.collectGarbage');
    const after = await this.counters();
    const delta = (name: string) =>
      (after.get(name) ?? 0) - (region.before.get(name) ?? 0);
    const end = Math.max(settled.lastChange, region.start);
    const tasks = settled.longTasks.filter(
      (task) => task.start >= region.start && task.start <= end,
    );
    return {
      settledMs: round(end - region.start),
      journeyMs: round(region.journeyMs),
      longTasks: tasks.length,
      blockingMs: round(
        tasks.reduce(
          (sum, task) => sum + Math.max(0, task.duration - blockingFloorMs),
          0,
        ),
      ),
      scriptMs: round(delta('ScriptDuration') * 1000),
      layoutMs: round(delta('LayoutDuration') * 1000),
      styleMs: round(delta('RecalcStyleDuration') * 1000),
      layouts: delta('LayoutCount'),
      styleRecalcs: delta('RecalcStyleCount'),
      heapMb: round((after.get('JSHeapUsedSize') ?? 0) / 1024 ** 2),
      domNodes: after.get('Nodes') ?? 0,
    };
  }

  async startProfile() {
    await this.session.send('Profiler.enable');
    await this.session.send('Profiler.setSamplingInterval', { interval: 200 });
    await this.session.send('Profiler.start');
  }

  async stopProfile(): Promise<unknown> {
    return Schema.decodeUnknownSync(Schema.Struct({ profile: Schema.Unknown }))(
      await this.session.send('Profiler.stop'),
    ).profile;
  }

  async heapSnapshot(file: string) {
    const stream = createWriteStream(file, { mode: 0o600 });
    const stop = this.session.on(
      'HeapProfiler.addHeapSnapshotChunk',
      (params) =>
        stream.write(
          Schema.decodeUnknownSync(Schema.Struct({ chunk: Schema.String }))(
            params,
          ).chunk,
        ),
    );
    await this.session.send('HeapProfiler.enable');
    await this.session.send('HeapProfiler.takeHeapSnapshot', {
      reportProgress: false,
    });
    stop();
    await new Promise<void>((done, fail) =>
      stream.end((error?: Error | null) => (error ? fail(error) : done())),
    );
  }

  onProblem(record: (problem: string) => void) {
    this.session.on('Runtime.exceptionThrown', (params) =>
      record(
        `page error: ${
          Schema.decodeUnknownSync(
            Schema.Struct({
              exceptionDetails: Schema.Struct({
                text: Schema.String,
                exception: Schema.optional(
                  Schema.Struct({
                    description: Schema.optional(Schema.String),
                  }),
                ),
              }),
            }),
          )(params).exceptionDetails.exception?.description?.split('\n')[0] ??
          'uncaught exception'
        }`,
      ),
    );
    this.session.on('Runtime.consoleAPICalled', (params) => {
      const call = Schema.decodeUnknownSync(
        Schema.Struct({
          type: Schema.String,
          args: Schema.Array(
            Schema.Struct({
              value: Schema.optional(Schema.Unknown),
              description: Schema.optional(Schema.String),
            }),
          ),
        }),
      )(params);
      if (call.type === 'error')
        record(
          `console error: ${call.args.map((arg) => arg.description ?? String(arg.value)).join(' ')}`,
        );
    });
  }
}

export type Region = {
  start: number;
  before: Map<string, number>;
  journeyMs: number;
};

function round(value: number) {
  return Math.round(value * 10) / 10;
}

function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length === 0) return Number.NaN;
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? Number.NaN)
    : round(((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2);
}

type Spread = { median: number; min: number; max: number };

export type Summary = Record<keyof Sample, Spread>;

export function summarize(samples: readonly Sample[]): Summary {
  const spread = (name: keyof Sample): Spread => {
    const values = samples.map((sample) => sample[name]);
    return {
      median: median(values),
      min: Math.min(...values),
      max: Math.max(...values),
    };
  };
  return {
    settledMs: spread('settledMs'),
    journeyMs: spread('journeyMs'),
    longTasks: spread('longTasks'),
    blockingMs: spread('blockingMs'),
    scriptMs: spread('scriptMs'),
    layoutMs: spread('layoutMs'),
    styleMs: spread('styleMs'),
    layouts: spread('layouts'),
    styleRecalcs: spread('styleRecalcs'),
    heapMb: spread('heapMb'),
    domNodes: spread('domNodes'),
  };
}

const cpuProfileSchema = Schema.Struct({
  nodes: Schema.Array(
    Schema.Struct({
      id: Schema.Number,
      callFrame: Schema.Struct({
        functionName: Schema.String,
        url: Schema.String,
        lineNumber: Schema.Number,
        columnNumber: Schema.Number,
      }),
    }),
  ),
  samples: Schema.optional(Schema.Array(Schema.Number)),
  timeDeltas: Schema.optional(Schema.Array(Schema.Number)),
});

export type HotFunction = { name: string; where: string; selfMs: number };

export function hotFunctions(profile: unknown, limit = 15): HotFunction[] {
  const {
    nodes,
    samples = [],
    timeDeltas = [],
  } = Schema.decodeUnknownSync(cpuProfileSchema)(profile);
  const frames = new Map(nodes.map((node) => [node.id, node.callFrame]));
  const totals = new Map<string, HotFunction>();
  for (const [index, id] of samples.entries()) {
    const frame = frames.get(id);
    const elapsed = (timeDeltas[index + 1] ?? 0) / 1000;
    if (frame === undefined || frame.functionName === '(idle)') continue;
    const file = frame.url
      .replace(/^https?:\/\/[^/]+/, '')
      .replace(/\?.*$/, '');
    const where =
      file === ''
        ? ''
        : `${file}:${frame.lineNumber + 1}:${frame.columnNumber + 1}`;
    const name = frame.functionName || '(anonymous)';
    const key = `${name} ${where}`;
    const total = totals.get(key) ?? { name, where, selfMs: 0 };
    total.selfMs += elapsed;
    totals.set(key, total);
  }
  return [...totals.values()]
    .map((entry) => ({ ...entry, selfMs: round(entry.selfMs) }))
    .toSorted((a, b) => b.selfMs - a.selfMs)
    .slice(0, limit);
}

function rankSumCounts(n: number, m: number): number[] {
  let table: number[][] = Array.from({ length: m + 1 }, () => [1]);
  for (let first = 1; first <= n; first += 1) {
    const next: number[][] = [[1]];
    for (let second = 1; second <= m; second += 1) {
      const counts = Array.from<number>({ length: first * second + 1 }).fill(0);
      const withoutSecond = next[second - 1] ?? [];
      const withoutFirst = table[second] ?? [];
      for (const [u, count] of withoutSecond.entries())
        counts[u] = (counts[u] ?? 0) + count;
      for (const [u, count] of withoutFirst.entries())
        counts[u + second] = (counts[u + second] ?? 0) + count;
      next.push(counts);
    }
    table = next;
  }
  return table[m] ?? [1];
}

export type Shift = { direction: 'higher' | 'lower' | 'same'; p: number };

export function shift(
  before: readonly number[],
  after: readonly number[],
): Shift {
  let higher = 0;
  for (const a of after)
    for (const b of before) higher += a > b ? 1 : a === b ? 0.5 : 0;
  const pairs = before.length * after.length;
  const lower = pairs - higher;
  if (higher === lower) return { direction: 'same', p: 1 };
  const counts = rankSumCounts(after.length, before.length);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const extreme = Math.floor(Math.max(higher, lower));
  const tail = counts.slice(extreme).reduce((sum, count) => sum + count, 0);
  return {
    direction: higher > lower ? 'higher' : 'lower',
    p: Math.round((tail / total) * 1000) / 1000,
  };
}
