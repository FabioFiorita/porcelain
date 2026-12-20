import { readFileSync, writeFileSync } from 'node:fs';
import { Schema } from 'effect';
import { CLIENT_ACCEPT } from '../apps/server/spec/kit/client-accept.ts';
import {
  seedLargeBranch,
  seedLargeChanges,
  seedLargeHistory,
} from '../apps/server/spec/kit/large-repository.ts';

const usage = `Usage: node scripts/transfer-benchmark.ts <command>
  seed <connection.json>
      Seed the instance's fixture repository with the large repository the
      transfer budget test uses: 2,000 commits with merges and tags, a branch
      of 300 new files on top of transfer-base, and 2,500 uncommitted changes.
  run <connection.json> [--rounds 9] [--out <file>]
      Time the changes list, the first History page and a ready walkthrough over
      HTTP on a web-verify instance started with --coding-tool, asking for the
      same wire format as the app, then print and save bytes and median
      milliseconds per route.
  compare <before.json> <after.json>
      Print both runs side by side. Run both on one machine, one after the other.`;

const connectionSchema = Schema.Struct({
  serverUrl: Schema.String,
  requiredOrigin: Schema.Struct({ http: Schema.String }),
  credentialFiles: Schema.Struct({ fixture: Schema.String }),
  fixtures: Schema.Struct({
    worktreeId: Schema.String,
    repositoryPath: Schema.String,
  }),
});
const credentialSchema = Schema.Struct({ credential: Schema.String });
const routeResultSchema = Schema.Struct({
  route: Schema.String,
  bytes: Schema.Number,
  medianMs: Schema.Number,
  minMs: Schema.Number,
  maxMs: Schema.Number,
});
const runSchema = Schema.Struct({
  rounds: Schema.Number,
  routes: Schema.Array(routeResultSchema),
});
type RouteResult = typeof routeResultSchema.Type;

const transferRoutes = [
  { route: '/changes', accept: CLIENT_ACCEPT.changes },
  { route: '/commits' },
  { route: '/walkthrough', accept: CLIENT_ACCEPT.walkthrough },
];

function connection(path: string) {
  return Schema.decodeUnknownSync(connectionSchema)(
    JSON.parse(readFileSync(path, 'utf8')),
  );
}

function client(path: string) {
  const card = connection(path);
  const { credential } = Schema.decodeUnknownSync(credentialSchema)(
    JSON.parse(readFileSync(card.credentialFiles.fixture, 'utf8')),
  );
  const worktree = `/api/worktrees/${card.fixtures.worktreeId}`;
  const send = async (
    method: string,
    route: string,
    {
      accept = 'application/json',
      body,
    }: { accept?: string | undefined; body?: unknown },
  ) => {
    const started = performance.now();
    const response = await fetch(
      new URL(`${worktree}${route}`, card.serverUrl),
      {
        method,
        headers: {
          authorization: `Bearer ${credential}`,
          origin: card.requiredOrigin.http,
          accept,
          'content-type': 'application/json',
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
    );
    const bytes = (await response.arrayBuffer()).byteLength;
    if (response.status !== 200)
      throw new Error(`${method} ${route} answered HTTP ${response.status}`);
    return { bytes, ms: performance.now() - started };
  };
  const readJson = async (route: string) => {
    const response = await fetch(
      new URL(`${worktree}${route}`, card.serverUrl),
      {
        headers: {
          authorization: `Bearer ${credential}`,
          origin: card.requiredOrigin.http,
        },
      },
    );
    const body: unknown = await response.json();
    return body;
  };
  return { send, readJson };
}

async function seed(path: string) {
  const repository = connection(path).fixtures.repositoryPath;
  seedLargeHistory(repository);
  await seedLargeBranch(repository, 'transfer-base');
  await seedLargeChanges(repository);
  process.stdout.write(`Seeded ${repository}\n`);
}

const walkthroughStatusSchema = Schema.Struct({
  walkthrough: Schema.NullOr(
    Schema.Struct({ state: Schema.Struct({ status: Schema.String }) }),
  ),
});

async function readyWalkthrough(api: ReturnType<typeof client>) {
  const status = async () =>
    Schema.decodeUnknownSync(walkthroughStatusSchema, {
      onExcessProperty: 'ignore',
    })(await api.readJson('/walkthrough')).walkthrough?.state.status;
  if ((await status()) !== 'ready')
    await api.send('POST', '/walkthrough', {
      body: { base: 'refs/heads/transfer-base' },
    });
  const deadline = Date.now() + 60_000;
  while ((await status()) !== 'ready') {
    if (Date.now() > deadline)
      throw new Error('The walkthrough was not ready within a minute');
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

function median(values: readonly number[]) {
  const sorted = values.toSorted((left, right) => left - right);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

async function run(path: string, rounds: number, out: string | undefined) {
  const api = client(path);
  await readyWalkthrough(api);
  const samples = new Map(
    transferRoutes.map(({ route }) => [route, [] as number[]]),
  );
  const bytes = new Map<string, number>();
  for (let round = 0; round < rounds + 1; round += 1)
    for (const { route, accept } of round % 2 === 0
      ? transferRoutes
      : transferRoutes.toReversed()) {
      const answer = await api.send('GET', route, { accept });
      bytes.set(route, answer.bytes);
      if (round > 0) samples.get(route)?.push(answer.ms);
    }
  const result = {
    rounds,
    routes: transferRoutes.map(({ route }): RouteResult => ({
      route,
      bytes: bytes.get(route) ?? 0,
      medianMs: median(samples.get(route) ?? []),
      minMs: Math.min(...(samples.get(route) ?? [])),
      maxMs: Math.max(...(samples.get(route) ?? [])),
    })),
  };
  if (out !== undefined)
    writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
  printRun(result.routes);
}

function printRun(routes: readonly RouteResult[]) {
  process.stdout.write(
    '| Route | Decoded bytes | Median ms | Range ms |\n|---|---:|---:|---:|\n',
  );
  for (const entry of routes)
    process.stdout.write(
      `| ${entry.route} | ${entry.bytes} | ${entry.medianMs.toFixed(1)} | ${entry.minMs.toFixed(1)}–${entry.maxMs.toFixed(1)} |\n`,
    );
}

function compare(beforePath: string, afterPath: string) {
  const load = (file: string) =>
    Schema.decodeUnknownSync(runSchema)(JSON.parse(readFileSync(file, 'utf8')));
  const before = load(beforePath);
  const after = load(afterPath);
  process.stdout.write(
    '| Route | Decoded bytes before | Decoded bytes after | Median ms before | Median ms after |\n|---|---:|---:|---:|---:|\n',
  );
  for (const entry of after.routes) {
    const old = before.routes.find((item) => item.route === entry.route);
    process.stdout.write(
      `| ${entry.route} | ${old?.bytes ?? '–'} | ${entry.bytes} | ${old?.medianMs.toFixed(1) ?? '–'} | ${entry.medianMs.toFixed(1)} |\n`,
    );
  }
}

function option(args: readonly string[], name: string) {
  const at = args.indexOf(name);
  return at === -1 ? undefined : args[at + 1];
}

const [command, first, second, ...rest] = process.argv.slice(2);
if (command === 'seed' && first) await seed(first);
else if (command === 'run' && first) {
  const args = [second ?? '', ...rest];
  await run(
    first,
    Number(option(args, '--rounds') ?? 9),
    option(args, '--out'),
  );
} else if (command === 'compare' && first && second) compare(first, second);
else {
  process.stderr.write(`${usage}\n`);
  process.exitCode = 1;
}
