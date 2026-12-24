import { Schema } from 'effect';
import { readServerHealth } from '../../verify-core/health.ts';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  appendFileSync,
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  IsolatedServer,
  Recorder,
} from '@porcelain/server/kit/isolated-server';
import { prepareRemote } from '@porcelain/server/kit/remote-computer';
import { BUILT_WEB, buildIsolatedServer } from '@porcelain/server/kit/sandbox';
import {
  worktreePort,
  memoryProblem,
  refuseMissing,
  sandboxProblems,
} from '../../verify-core/cli.ts';
import {
  connectionCard,
  connectionSchema,
} from '../../verify-core/connection.ts';
import {
  repositoryRoot as root,
  type Life,
} from '../../verify-core/registry.ts';
import { builtWebFingerprint, registry } from './instance.ts';
import { verificationEnvironment } from '../../verify-core/environment.ts';

export const vp = join(root, 'apps/web/node_modules/.bin/vp');
const readyTimeoutMs = 60 * 1000;
const productionBuildTimeoutMs = 5 * 60 * 1000;
const remotePollMs = 200;
export const remoteRequest = 'remote-request';
export const remoteFailed = 'remote-failed';
const startOptions = Schema.Struct({
  desktop: Schema.Boolean,
  codingTool: Schema.Boolean,
  walkthroughSample: Schema.Boolean,
  realTiming: Schema.Boolean,
  production: Schema.Boolean,
});

async function reachable(url: string, deadline: number): Promise<void> {
  for (;;) {
    const answered = await fetch(url).then(
      (response) => response.ok,
      () => false,
    );
    if (answered) return;
    if (Date.now() > deadline)
      throw new Error(`Vite did not answer ${url} in time`);
    await sleep(200);
  }
}
async function buildWeb(outDir: string, evidence: string, desktop: boolean) {
  const logPath = join(evidence, 'web-build.log');
  const log = openSync(logPath, 'a', 0o600);
  const build = spawn(
    vp,
    [
      'build',
      '--mode',
      desktop ? 'desktop' : 'production',
      '--outDir',
      outDir,
      '--emptyOutDir',
    ],
    {
      cwd: join(root, 'apps/web'),
      env: {
        ...verificationEnvironment(process.env),
        NODE_ENV: 'production',
      },
      stdio: ['ignore', log, log],
      timeout: productionBuildTimeoutMs,
    },
  );
  closeSync(log);
  await once(build, 'exit');
  if (build.exitCode !== 0)
    throw new Error(`The web build failed. Read ${logPath}`);
}
async function serveVite(
  server: IsolatedServer,
  evidence: string,
  desktop: boolean,
  life: Pick<Life, 'stop'>,
): Promise<string> {
  const port = await worktreePort(root);
  const origin = `http://127.0.0.1:${port}`;
  const log = openSync(join(evidence, 'vite.log'), 'a', 0o600);
  const web = spawn(
    vp,
    [
      'dev',
      '--mode',
      desktop ? 'desktop' : 'test',
      '--host',
      '127.0.0.1',
      '--port',
      String(port),
      '--strictPort',
    ],
    {
      cwd: join(root, 'apps/web'),
      env: {
        ...verificationEnvironment(process.env),
        PORCELAIN_API_TARGET: server.address,
        PORCELAIN_OWNER_SOCKET: server.socketPath,
      },
      stdio: ['ignore', log, log],
    },
  );
  closeSync(log);
  web.once('error', () => life.stop('Vite failed to start'));
  web.once('exit', () => life.stop('Vite exited'));
  await reachable(`${origin}/src/main.tsx`, Date.now() + readyTimeoutMs);
  return origin;
}
function serveRemote(
  folder: string,
  id: string,
  build: string,
  life: Pick<Life, 'secret' | 'onStop'>,
) {
  let started = false;
  const timer = setInterval(() => {
    const request = join(folder, remoteRequest);
    if (started || !existsSync(request)) return;
    started = true;
    clearInterval(timer);
    const startRemote = async () => {
      await unlink(request);
      const remote = await IsolatedServer.start(root, build);
      life.onStop(async () => {
        await remote.stop();
      });
      life.secret(remote.credential, remote.desktopCredential);
      const recorder = new Recorder();
      recorder.phase = 'follow-up';
      await prepareRemote(remote, recorder);
      const current = registry
        .list()
        .find((entry) => entry.instance.id === id)?.instance;
      if (current === undefined) return;
      registry.update(current, (instance) => ({
        ...instance,
        secrets: [
          ...instance.secrets,
          remote.credential,
          remote.desktopCredential,
        ],
        detail: {
          ...instance.detail,
          remote: {
            manifest: remote.manifestPath,
            address: remote.address,
            repository: remote.repository,
          },
        },
      }));
    };
    startRemote().catch((error: unknown) => {
      writeFileSync(
        join(folder, remoteFailed),
        `${error instanceof Error ? error.message : String(error)}\n`,
      );
    });
  }, remotePollMs);
  life.onStop(() => {
    clearInterval(timer);
  });
}
export function serve(folder: string): Promise<void> {
  return registry.serve(folder, async (life) => {
    const { desktop, codingTool, walkthroughSample, production, ...timing } =
      Schema.decodeUnknownSync(startOptions)(life.options);
    if (production || timing.realTiming)
      process.env.PORCELAIN_DEV_TIMING = 'production';
    const realTiming = process.env.PORCELAIN_DEV_TIMING === 'production';
    const evidence = registry.evidenceFolder(life.id);
    const build = join(folder, 'build');
    await buildIsolatedServer(build);
    const webFingerprint = production ? builtWebFingerprint() : undefined;
    if (production) await buildWeb(join(build, BUILT_WEB), evidence, desktop);
    const server = await IsolatedServer.start(
      root,
      build,
      walkthroughSample ? 'walkthrough' : undefined,
      (text) => appendFileSync(join(evidence, 'server.log'), text),
    );
    server.exited.then(
      () => life.stop('the server exited'),
      () => life.stop('the server failed'),
    );
    life.onStop(async () => {
      await server.stop();
    });
    life.secret(server.credential, server.desktopCredential);
    const recorder = new Recorder();
    recorder.phase = 'follow-up';
    const owner = server.session(recorder, { projectId: '', worktreeId: '' });
    if (codingTool) await owner.installCodingTool();
    const origin = production
      ? server.address
      : await serveVite(server, evidence, desktop, life);
    serveRemote(folder, life.id, build, life);
    const { environmentId } = await readServerHealth(server.address);
    const ids = await server.sampleIds();
    const manifest = Schema.decodeUnknownSync(
      Schema.Struct({
        credentialFile: Schema.String,
        dataDirectory: Schema.String,
      }),
    )(JSON.parse(readFileSync(server.manifestPath, 'utf8')));
    await life.evidence().json('start', {
      web: origin,
      mode: desktop ? 'desktop' : 'web',
      build: production ? 'production' : 'development',
      realTiming,
      gitActionDeadlineMs: server.fixture.gitActionDeadlineMs,
      codingTool: codingTool ? server.fixture.codingTool.command : null,
    });
    return {
      web: origin,
      address: server.address,
      environmentId,
      projectId: ids.projectId,
      worktreeId: ids.worktreeId,
      ownerSocketPath: server.socketPath,
      serverDataDirectory: manifest.dataDirectory,
      credentialFiles: { fixture: manifest.credentialFile },
      repository: server.repository,
      projectHome: server.projectHome,
      desktop,
      production,
      realTiming,
      webFingerprint,
      manifest: server.manifestPath,
    };
  });
}
export async function start(options: typeof startOptions.Encoded) {
  refuseMissing([
    ...sandboxProblems(),
    memoryProblem(),
    existsSync(vp)
      ? undefined
      : 'Vite+ is missing: run pnpm install --frozen-lockfile',
  ]);
  const instance = await registry.launch(
    options,
    readyTimeoutMs * 2 + (options.production ? productionBuildTimeoutMs : 0),
  );
  if (instance.connectionPath === undefined)
    throw new Error('The web launcher published no connection metadata');
  const card = connectionCard(
    Schema.decodeUnknownSync(connectionSchema)(
      JSON.parse(readFileSync(instance.connectionPath, 'utf8')),
    ),
    instance.connectionPath,
    instance.readyMs,
  );
  return { instance, card };
}
