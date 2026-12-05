import type { CDPSession, Page } from 'playwright';
import { setTimeout as sleep } from 'node:timers/promises';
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
  settledMs: 'time until the page and network stop changing (ms)',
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

export const observerScript = `(() => {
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

const observedSchema = Schema.Struct({
  now: Schema.Number,
  state: Schema.Struct({
    lastChange: Schema.Number,
    longTasks: Schema.Array(
      Schema.Struct({ start: Schema.Number, duration: Schema.Number }),
    ),
  }),
});
type Observed = {
  now: number;
  lastChange: number;
  longTasks: readonly { start: number; duration: number }[];
};

const metricsSchema = Schema.Struct({
  metrics: Schema.Array(
    Schema.Struct({ name: Schema.String, value: Schema.Number }),
  ),
});

async function observed(page: Page): Promise<Observed> {
  const { now, state } = Schema.decodeUnknownSync(observedSchema)(
    await page.evaluate((): { now: number; state: unknown } => {
      const state: unknown = Reflect.get(globalThis, '__porcelainProfile');
      return { now: performance.now(), state };
    }),
  );
  return { now, ...state };
}

async function counters(cdp: CDPSession): Promise<Map<string, number>> {
  const { metrics } = Schema.decodeUnknownSync(metricsSchema)(
    await cdp.send('Performance.getMetrics'),
  );
  return new Map(metrics.map(({ name, value }) => [name, value]));
}

type Traffic = { pending: number; lastEnd: number };
const traffic = new WeakMap<Page, Traffic>();

export function trackRequests(page: Page) {
  const state: Traffic = { pending: 0, lastEnd: Date.now() };
  traffic.set(page, state);
  const done = () => {
    state.pending = Math.max(0, state.pending - 1);
    state.lastEnd = Date.now();
  };
  page.on('request', () => {
    state.pending += 1;
  });
  page.on('requestfinished', done);
  page.on('requestfailed', done);
}

async function quiet(page: Page): Promise<Observed | undefined> {
  const deadline = Date.now() + settleLimitMs;
  const network = traffic.get(page);
  while (Date.now() < deadline) {
    const now = await observed(page);
    const idle =
      network === undefined ||
      (network.pending === 0 && Date.now() - network.lastEnd >= quietMs);
    if (idle && now.now - now.lastChange >= quietMs) return now;
    await sleep(quietPollMs);
  }
  return undefined;
}

export async function applyConditions(
  cdp: CDPSession,
  conditions: Pick<Conditions, 'cpu' | 'network'>,
) {
  await cdp.send('Performance.enable', { timeDomain: 'timeTicks' });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: conditions.cpu });
  const network = networkPresets[conditions.network];
  if (network !== undefined) {
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      ...network,
    });
  }
}

export type Region = {
  start: number;
  before: Map<string, number>;
  journeyMs: number;
};

export async function beginRegion(page: Page, cdp: CDPSession) {
  const before = await counters(cdp);
  return { before, start: (await observed(page)).now };
}

export async function beginLoad(cdp: CDPSession) {
  return { before: await counters(cdp), start: 0 };
}

export async function settle(page: Page) {
  return (await quiet(page)) !== undefined;
}

export async function endRegion(
  page: Page,
  cdp: CDPSession,
  region: Region,
): Promise<Sample | undefined> {
  const settled = await quiet(page);
  if (settled === undefined) return undefined;
  await cdp.send('HeapProfiler.collectGarbage');
  const after = await counters(cdp);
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
