import {
  chromium,
  type Browser,
  type BrowserContext,
  type Page,
} from 'playwright';
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { Schema } from 'effect';
import { Refusal, Usage } from '../../verify-core/cli.ts';
import { buildIdentity } from '../../verify-core/connection.ts';
import { repositoryRoot } from '../../verify-core/registry.ts';
import { firstLine } from './attempts.ts';
import { pair } from './browser.ts';
import { registry, type WebInstance } from './instance.ts';
import {
  applyConditions,
  beginLoad,
  beginRegion,
  type Conditions,
  endRegion,
  hotFunctions,
  type HotFunction,
  metricLabels,
  metricNames,
  conditionKeys,
  isNetwork,
  type Network,
  networkPresets,
  observerScript,
  type Sample,
  settle,
  shift,
  type Shift,
  trackRequests,
  summarize,
} from './measure.ts';
import { resolved } from './sweep.ts';

type Journey = (context: { page: Page }) => Promise<void>;

const heights: Record<number, number> = { 1440: 900, 1080: 810, 414: 896 };
const cpuRates = [1, 2, 4, 6] as const;
const maxRuns = 20;
const withheld = 'A secret survived redaction, so this record was withheld.\n';

export type ProfileOptions = {
  entry: string;
  journey: string | undefined;
  runs: number;
  cpu: number;
  network: Network;
  width: number;
  heap: boolean;
  video: boolean;
};

export function profileOptions(args: readonly string[]): ProfileOptions {
  const { values } = parseArgs({
    args: [...args],
    options: {
      instance: { type: 'string' },
      route: { type: 'string' },
      journey: { type: 'string' },
      runs: { type: 'string', default: '10' },
      cpu: { type: 'string', default: '1' },
      network: { type: 'string', default: 'none' },
      width: { type: 'string', default: '1440' },
      heap: { type: 'boolean', default: false },
      video: { type: 'boolean', default: false },
    },
    allowPositionals: true,
    strict: true,
  });
  const runs = Number(values.runs);
  const cpu = Number(values.cpu);
  const width = Number(values.width);
  if (values.route === undefined)
    throw new Usage(
      'profile needs --route <path or feature map>: the page a journey starts on, or the page whose load is measured.',
    );
  if (!Number.isInteger(runs) || runs < 3 || runs > maxRuns)
    throw new Usage(
      `--runs takes 3 to ${maxRuns}: one run cannot separate a change from noise.`,
    );
  if (!cpuRates.some((rate) => rate === cpu))
    throw new Usage(`--cpu takes ${cpuRates.join(', ')} (slowdown factor).`);
  if (heights[width] === undefined)
    throw new Usage('--width takes 1440, 1080 or 414, the sweep widths.');
  const network = values.network;
  if (!isNetwork(network))
    throw new Usage(
      `--network takes ${Object.keys(networkPresets).join(' or ')}.`,
    );
  if (values.journey !== undefined && !existsSync(values.journey))
    throw new Usage(`The journey ${values.journey} does not exist.`);
  return {
    entry: values.route,
    journey: values.journey && resolve(values.journey),
    runs,
    cpu,
    network,
    width,
    heap: values.heap,
    video: values.video,
  };
}

function isJourney(value: unknown): value is Journey {
  return typeof value === 'function';
}

async function loadJourney(file: string): Promise<Journey> {
  const module: unknown = await import(pathToFileURL(file).href);
  const journey =
    typeof module === 'object' && module !== null && 'default' in module
      ? module.default
      : undefined;
  if (!isJourney(journey))
    throw new Usage(
      `${file} must export default async function ({ page }) that performs the action and returns; profile waits for the page to stop changing.`,
    );
  return async (context) => {
    await journey(context);
  };
}

type Artifacts = {
  cpuProfile?: string;
  heap?: string;
  video?: boolean;
  screenshot?: string;
};
type Run = { sample?: Sample; problems: string[]; hot?: HotFunction[] };

async function runOnce(
  browser: Browser,
  signed: Awaited<ReturnType<BrowserContext['storageState']>>,
  url: URL,
  conditions: Conditions,
  journey: Journey | undefined,
  folder: string,
  artifacts?: Artifacts,
): Promise<Run & { video?: string }> {
  const problems: string[] = [];
  const context = await browser.newContext({
    storageState: signed,
    viewport: { width: conditions.width, height: conditions.height },
    reducedMotion: 'reduce',
    ...(artifacts?.video
      ? {
          recordVideo: {
            dir: folder,
            size: { width: conditions.width, height: conditions.height },
          },
        }
      : {}),
  });
  try {
    await context.addInitScript(observerScript);
    const page = await context.newPage();
    trackRequests(page);
    page.on('pageerror', (error) =>
      problems.push(`page error: ${firstLine(error)}`),
    );
    page.on('console', (message) => {
      if (message.type() === 'error')
        problems.push(`console error: ${message.text()}`);
    });
    const cdp = await context.newCDPSession(page);
    await applyConditions(cdp, conditions);
    if (artifacts?.cpuProfile !== undefined) {
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
    }
    const startProfile = async () => {
      if (artifacts?.cpuProfile !== undefined) await cdp.send('Profiler.start');
    };
    let region;
    if (journey === undefined) {
      const began = await beginLoad(cdp);
      await startProfile();
      const started = Date.now();
      const response = await page.goto(url.href, { waitUntil: 'load' });
      if (response !== null && !response.ok())
        problems.push(`the page answered HTTP ${response.status()}`);
      region = { ...began, journeyMs: Date.now() - started };
    } else {
      await page.goto(url.href, { waitUntil: 'load' });
      if (!(await settle(page)))
        problems.push('the starting page kept changing for 30 s');
      const began = await beginRegion(page, cdp);
      await startProfile();
      const started = Date.now();
      await journey({ page }).catch(async (error: unknown) => {
        await page.screenshot({ path: join(folder, 'journey-failed.png') });
        throw new Refusal(
          `the journey failed: ${firstLine(error)}; its last screen is journey-failed.png`,
          { cause: error },
        );
      });
      region = { ...began, journeyMs: Date.now() - started };
    }
    const landed = new URL(page.url());
    if (journey === undefined && landed.pathname !== url.pathname)
      problems.push(`landed on ${landed.pathname} instead`);
    const sample = await endRegion(page, cdp, region);
    if (sample === undefined)
      problems.push('the page kept changing for 30 s after the action');
    let hot: HotFunction[] | undefined;
    if (artifacts?.cpuProfile !== undefined) {
      const { profile } = Schema.decodeUnknownSync(
        Schema.Struct({ profile: Schema.Unknown }),
      )(await cdp.send('Profiler.stop'));
      await writeFile(artifacts.cpuProfile, JSON.stringify(profile), {
        mode: 0o600,
      });
      hot = hotFunctions(profile);
    }
    if (artifacts?.heap !== undefined) await heapSnapshot(cdp, artifacts.heap);
    if (artifacts?.screenshot !== undefined)
      await page.screenshot({ path: artifacts.screenshot });
    const video = page.video();
    return {
      ...(sample === undefined ? {} : { sample }),
      problems,
      ...(hot === undefined ? {} : { hot }),
      ...(video === null ? {} : { video: await video.path() }),
    };
  } finally {
    await context.close();
  }
}

async function heapSnapshot(
  cdp: Awaited<ReturnType<BrowserContext['newCDPSession']>>,
  file: string,
) {
  const stream = createWriteStream(file, { mode: 0o600 });
  const write = (event: { chunk: string }) => stream.write(event.chunk);
  cdp.on('HeapProfiler.addHeapSnapshotChunk', write);
  await cdp.send('HeapProfiler.enable');
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  cdp.off('HeapProfiler.addHeapSnapshotChunk', write);
  await new Promise<void>((done, fail) =>
    stream.end((error?: Error | null) => (error ? fail(error) : done())),
  );
}

const sampleSchema = Schema.Struct({
  settledMs: Schema.Number,
  journeyMs: Schema.Number,
  longTasks: Schema.Number,
  blockingMs: Schema.Number,
  scriptMs: Schema.Number,
  layoutMs: Schema.Number,
  styleMs: Schema.Number,
  layouts: Schema.Number,
  styleRecalcs: Schema.Number,
  heapMb: Schema.Number,
  domNodes: Schema.Number,
});
const profileRecordSchema = Schema.Struct({
  build: Schema.Struct({
    commit: Schema.NullOr(Schema.String),
    dirty: Schema.NullOr(Schema.Boolean),
  }),
  conditions: Schema.Struct({
    route: Schema.String,
    journey: Schema.NullOr(Schema.String),
    journeyHash: Schema.NullOr(Schema.String),
    cpu: Schema.Number,
    network: Schema.String,
    width: Schema.Number,
    height: Schema.Number,
    webMode: Schema.String,
  }),
  samples: Schema.Array(sampleSchema),
});
export type ProfileRecord = typeof profileRecordSchema.Type;

function summaryTable(samples: readonly Sample[]) {
  const summary = summarize(samples);
  return [
    '| Metric | Median | Min | Max |',
    '| --- | ---: | ---: | ---: |',
    ...metricNames.map(
      (name) =>
        `| ${metricLabels[name]} | ${summary[name].median} | ${summary[name].min} | ${summary[name].max} |`,
    ),
  ].join('\n');
}

function profileIndex(record: {
  build: ProfileRecord['build'];
  conditions: Conditions;
  samples: readonly Sample[];
  problems: readonly string[];
  hot: readonly HotFunction[];
  files: Record<string, string>;
}): string {
  const { conditions } = record;
  const action =
    conditions.journey === null
      ? `load ${conditions.route}`
      : `journey ${conditions.journey} (${conditions.journeyHash}) from ${conditions.route}`;
  return `# Profile

Commit ${record.build.commit ?? 'unknown'}${record.build.dirty ? ' with uncommitted changes' : ''}. Action: ${action}. CPU ${conditions.cpu}× slower, network ${conditions.network}, ${conditions.width} × ${conditions.height}, ${conditions.webMode} web mode (Vite development build: compare only with another profile, never with production numbers).

## Problems

${record.problems.length === 0 ? 'None.' : record.problems.map((problem) => `- ${problem}`).join('\n')}

## ${record.samples.length} measured runs

${record.samples.length === 0 ? 'No run finished.' : summaryTable(record.samples)}

## Hottest functions (self time, evidence run)

${
  record.hot.length === 0
    ? 'No CPU profile.'
    : [
        '| Self ms | Function | Source |',
        '| ---: | --- | --- |',
        ...record.hot.map(
          (entry) =>
            `| ${entry.selfMs} | ${entry.name} | ${entry.where || '—'} |`,
        ),
      ].join('\n')
}

## Files

The evidence run repeats the action once more with the CPU profiler${Object.keys(record.files).length > 2 ? ' and the requested captures' : ''}; its numbers are excluded from the table because profiling slows it down. Open the .cpuprofile or .heapsnapshot in Chrome DevTools (Performance or Memory panel).

${Object.entries(record.files)
  .map(([name, file]) => `- ${name}: [${file}](${file})`)
  .join('\n')}
`;
}

export async function profile(
  instance: WebInstance,
  args: readonly string[],
): Promise<string> {
  const options = profileOptions(args);
  const path = resolved(instance, options.entry);
  if (typeof path !== 'string') throw new Usage(path.skipped);
  const journey =
    options.journey === undefined
      ? undefined
      : await loadJourney(options.journey);
  const conditions: Conditions = {
    route: path,
    journey:
      options.journey === undefined
        ? null
        : relative(repositoryRoot, options.journey),
    journeyHash:
      options.journey === undefined
        ? null
        : createHash('sha256')
            .update(await readFile(options.journey))
            .digest('hex')
            .slice(0, 12),
    cpu: options.cpu,
    network: options.network,
    width: options.width,
    height: heights[options.width] ?? 900,
    webMode: instance.detail.desktop ? 'desktop' : 'test',
  };
  const redactor = registry.redactor(instance);
  const recorder = redactor.recorder();
  const record = await registry.evidence(instance).claim('profile', 'json');
  const folder = record.replace(/\.json$/, '');
  await mkdir(folder, { recursive: true, mode: 0o700 });
  const url = new URL(path, instance.detail.web);
  const samples: Sample[] = [];
  const problems: string[] = [];
  const files: Record<string, string> = {};
  let hot: HotFunction[] = [];
  const browser = await chromium.launch();
  try {
    const pairing = await browser.newContext();
    const signed = await pair(await pairing.newPage(), instance, recorder).then(
      () => pairing.storageState({ indexedDB: true }),
    );
    await pairing.close();
    for (let run = 1; run <= options.runs; run += 1) {
      const result = await runOnce(
        browser,
        signed,
        url,
        conditions,
        journey,
        folder,
      );
      if (result.sample !== undefined) samples.push(result.sample);
      problems.push(...result.problems.map((line) => `run ${run}: ${line}`));
    }
    const artifacts: Artifacts = {
      cpuProfile: join(folder, 'evidence-run.cpuprofile'),
      screenshot: join(folder, 'evidence-run.png'),
      ...(options.heap
        ? { heap: join(folder, 'evidence-run.heapsnapshot') }
        : {}),
      ...(options.video ? { video: true } : {}),
    };
    const evidence = await runOnce(
      browser,
      signed,
      url,
      conditions,
      journey,
      folder,
      artifacts,
    );
    problems.push(...evidence.problems.map((line) => `evidence run: ${line}`));
    hot = evidence.hot ?? [];
    for (const [name, file] of [
      ['CPU profile', artifacts.cpuProfile],
      ['final screen', artifacts.screenshot],
      ['heap snapshot', artifacts.heap],
      ['video', evidence.video],
    ] as const)
      if (file !== undefined && existsSync(file))
        files[name] = relative(folder, file);
    if (options.video && files['video'] === undefined)
      problems.push(
        'the video was not saved: Playwright needs its ffmpeg (pnpm exec playwright install ffmpeg)',
      );
  } catch (error) {
    problems.push(`The profile stopped: ${firstLine(error)}`);
  } finally {
    await browser.close();
  }
  const safe = (text: string) => {
    const clean = redactor.text(recorder.scrub(text));
    return recorder.leaks(clean) > 0 ? withheld : clean;
  };
  const build = buildIdentity(repositoryRoot);
  const index = join(folder, 'index.md');
  await writeFile(
    index,
    safe(profileIndex({ build, conditions, samples, problems, hot, files })),
    { mode: 0o600 },
  );
  await writeFile(
    record,
    safe(
      `${JSON.stringify(
        {
          command: args,
          index,
          build,
          conditions,
          samples,
          summary: samples.length === 0 ? null : summarize(samples),
          hot,
          files,
          problems,
        },
        null,
        2,
      )}\n`,
    ),
    { mode: 0o600 },
  );
  if (problems.length > 0 || samples.length < options.runs)
    throw new Refusal(
      `The profile found ${problems.length} problem${problems.length === 1 ? '' : 's'}. First: ${safe(problems[0] ?? 'a run did not finish').trimEnd()}\nread ${index}`,
    );
  return `${summaryTable(samples)}\n\nrecord ${record}\nindex ${index}\n`;
}

const significant = 0.05;

function verdict(change: Shift): string {
  if (change.direction === 'same' || change.p >= significant)
    return `within noise (p ${change.p})`;
  return `${change.direction === 'higher' ? 'worse' : 'better'} (p ${change.p})`;
}

export function compareProfiles(
  before: ProfileRecord,
  after: ProfileRecord,
): string {
  const differ = conditionKeys.filter(
    (key) => before.conditions[key] !== after.conditions[key],
  );
  if (differ.length > 0)
    throw new Refusal(
      `The profiles ran under different conditions (${differ.map((key) => `${key}: ${String(before.conditions[key])} vs ${String(after.conditions[key])}`).join('; ')}); rerun one with the other's flags and the same journey file.`,
    );
  if (before.samples.length < 3 || after.samples.length < 3)
    throw new Refusal('Each profile needs at least 3 finished runs.');
  const a = summarize(before.samples);
  const b = summarize(after.samples);
  const change = (from: number, to: number) =>
    from === 0
      ? to === 0
        ? '0%'
        : 'new'
      : `${to >= from ? '+' : ''}${Math.round(((to - from) / from) * 100)}%`;
  const commit = (record: ProfileRecord) =>
    `${record.build.commit?.slice(0, 10) ?? 'unknown'}${record.build.dirty ? ' (dirty)' : ''}`;
  return `Before ${commit(before)}, after ${commit(after)}; ${before.samples.length} and ${after.samples.length} runs. Lower is better for every metric; "better" or "worse" means a one-sided Mann-Whitney test puts the shift below p ${significant}; more runs separate smaller changes.

| Metric | Before median (min–max) | After median (min–max) | Change | Verdict |
| --- | ---: | ---: | ---: | --- |
${metricNames
  .map(
    (name) =>
      `| ${metricLabels[name]} | ${a[name].median} (${a[name].min}–${a[name].max}) | ${b[name].median} (${b[name].min}–${b[name].max}) | ${change(a[name].median, b[name].median)} | ${verdict(
        shift(
          before.samples.map((sample) => sample[name]),
          after.samples.map((sample) => sample[name]),
        ),
      )} |`,
  )
  .join('\n')}
`;
}

async function readRecord(file: string): Promise<ProfileRecord> {
  return Schema.decodeUnknownSync(profileRecordSchema)(
    JSON.parse(await readFile(file, 'utf8')),
  );
}

export async function compareFiles(args: readonly string[]): Promise<string> {
  const [before, after, ...extra] = args.filter((arg) => arg.endsWith('.json'));
  if (before === undefined || after === undefined || extra.length > 0)
    throw new Usage(
      'profile-compare takes two profile records: <before NNN-profile.json> <after NNN-profile.json>.',
    );
  return compareProfiles(await readRecord(before), await readRecord(after));
}
