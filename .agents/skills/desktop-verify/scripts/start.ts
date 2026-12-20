import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { Schema } from 'effect';
import { readServerHealth } from '../../verify-core/health.ts';
import { disposableMacKeychain } from '@porcelain/desktop/kit/disposable-mac-keychain';
import { launchOptions, sampleRepository } from '@porcelain/desktop/kit/launch';
import { electronExecutable, stageDesktop } from '@porcelain/desktop/kit/stage';
import { ownerStatus } from '@porcelain/server/kit/owner';
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verificationEnvironment } from '../../verify-core/environment.ts';
import { buildFingerprint } from '../../verify-core/fingerprint.ts';
import { freePort, onPath } from '../../verify-core/cli.ts';
import { ElectronApp } from './electron-app.ts';
import {
  buildIdentity,
  connectionSchema,
  shellCommand,
} from '../../verify-core/connection.ts';
import { processCaptureProblem } from '../../verify-core/processes.ts';
import { repositoryRoot } from '../../verify-core/registry.ts';

export const desktopInputs = {
  roots: [
    'apps/desktop/src',
    'apps/desktop/spec/kit',
    'apps/web/src',
    'apps/web/public',
    'apps/web/index.html',
    'apps/web/vite.config.ts',
  ],
  apps: ['apps/desktop', 'apps/web'],
};

export const desktopConnectionSchema = Schema.Struct({
  ...connectionSchema.fields,
  app: Schema.Struct({
    productName: Schema.String,
    osName: Schema.String,
    executablePath: Schema.String,
    bundlePath: Schema.NullOr(Schema.String),
    pid: Schema.Number,
    serverPid: Schema.Number,
    profilePath: Schema.String,
    stagedPath: Schema.String,
  }),
  rendererUrl: Schema.String,
  rendererCdpEndpoint: Schema.String,
  electron: Schema.Struct({
    launchOptionsFile: Schema.String,
    lifecycleEntryPoint: Schema.String,
  }),
  capabilities: Schema.Struct({ macOSOnly: Schema.Array(Schema.String) }),
});

export function desktopProblems(): string[] {
  const problems: string[] = [];
  try {
    if (!existsSync(electronExecutable())) throw new Error('missing');
  } catch {
    problems.push(
      'Electron is missing for apps/desktop; run pnpm install --frozen-lockfile with the project toolchain. Do not change install policy.',
    );
  }
  for (const tool of ['git', 'pnpm'])
    if (!onPath(tool)) problems.push(`${tool} is missing from PATH`);
  const capture = processCaptureProblem();
  if (capture !== undefined) problems.push(capture);
  if (
    process.platform === 'linux' &&
    !process.env.DISPLAY &&
    !process.env.WAYLAND_DISPLAY
  )
    problems.push(
      'No display is configured; open an owned shell with xvfb-run -a sh and keep it open through stop, or use a desktop session.',
    );
  if (process.platform !== 'darwin' && process.platform !== 'linux')
    problems.push('The desktop launcher supports macOS and Linux');
  return problems;
}

export async function startDesktop(input: {
  id: string;
  evidenceDirectory: string;
  sourceFingerprint?: string;
  codingToolDirectory?: string;
  own?: (pid: number) => void;
  onStop?: (stop: () => Promise<void>) => void;
}) {
  const workspace = await mkdtemp(join(temporaryRoot, 'porcelain-desktop-'));
  const stagedPath = join(workspace, 'app');
  const profilePath = join(workspace, 'profile');
  let electron: ElectronApp | undefined;
  let child: ElectronApp['process'] | undefined;
  let awake: ReturnType<typeof spawn> | undefined;
  let stopped: Promise<void> | undefined;
  let keychain: ReturnType<typeof disposableMacKeychain> | undefined;
  const stop = () =>
    (stopped ??= (async () => {
      if (
        electron !== undefined &&
        child !== undefined &&
        child.exitCode === null &&
        child.signalCode === null
      ) {
        const running = electron;
        const captured = child;
        const exited = new Promise<void>((done) =>
          captured.once('close', () => done()),
        );
        const deadline = setTimeout(() => captured.kill('SIGKILL'), 15_000);
        try {
          await running
            .evaluate(({ app }) => app.quit())
            .catch((error: unknown) => {
              if (
                !(error instanceof Error) ||
                !error.message.includes('closed')
              )
                throw error;
            });
          running.close();
          await exited;
        } finally {
          clearTimeout(deadline);
        }
      }
      const orphan = child;
      if (
        electron === undefined &&
        orphan !== undefined &&
        orphan.exitCode === null &&
        orphan.signalCode === null
      ) {
        const closed = new Promise<void>((done) =>
          orphan.once('close', () => done()),
        );
        orphan.kill('SIGKILL');
        await closed;
      }
      if (
        electron !== undefined &&
        child !== undefined &&
        (child.exitCode !== 0 || child.signalCode !== null)
      )
        throw new Error(
          `Porcelain Dev did not exit cleanly: ${child.exitCode}, ${child.signalCode}; private runtime kept`,
        );
      const log = join(profilePath, 'logs/server.log');
      if (existsSync(log))
        await cp(log, join(input.evidenceDirectory, 'server.log'));
      if (awake !== undefined) awake.kill('SIGTERM');
      await rm(workspace, { recursive: true, force: true });
    })().then(
      () => keychain?.verifyAfterTeardown(),
      (failure: unknown) => {
        try {
          keychain?.verifyAfterTeardown();
        } catch (error) {
          throw new AggregateError(
            [failure, error],
            'Desktop verifier cleanup failed',
          );
        }
        throw failure;
      },
    ));
  input.onStop?.(stop);
  try {
    if (process.platform === 'darwin') {
      awake = spawn('caffeinate', ['-d', '-u', '-w', String(process.pid)], {
        stdio: 'ignore',
      });
      if (awake.pid !== undefined) input.own?.(awake.pid);
    }
    await stageDesktop({
      directory: stagedPath,
      productName: 'Porcelain Dev',
      web: true,
    });
    const repositoryPath = await sampleRepository(workspace);
    const port = await freePort();
    const options = launchOptions({
      app: stagedPath,
      profile: profilePath,
      projectHome: repositoryPath,
      switches: [`--remote-debugging-port=${port}`],
    });
    const home = join(workspace, 'home');
    await mkdir(home);
    options.env = verificationEnvironment(
      { ...options.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config') },
      input.codingToolDirectory,
    );
    if (process.platform === 'darwin') {
      keychain = disposableMacKeychain(home, options.env);
      keychain.setup();
    }
    const launchOptionsFile = join(workspace, 'electron-launch.json');
    await writeFile(
      launchOptionsFile,
      `${JSON.stringify(options, null, 2)}\n`,
      { mode: 0o600 },
    );
    electron = await ElectronApp.launch(options, port, (started) => {
      child = started;
      if (started.pid !== undefined) input.own?.(started.pid);
      started.stderr?.on('data', (chunk: Buffer) => {
        appendFileSync(join(input.evidenceDirectory, 'electron.log'), chunk);
      });
    });
    const app = electron.process;
    if (app.pid === undefined) throw new Error('Electron returned no app PID');
    const page = await electron.window(
      (url) => url.protocol === 'porcelain:' && url.pathname !== '/pair',
    );
    page.close();
    const identity = Schema.decodeUnknownSync(
      Schema.Struct({
        productName: Schema.String,
        packaged: Schema.Boolean,
        profilePath: Schema.String,
      }),
    )(
      await electron.evaluate(({ app }) => ({
        productName: app.getName(),
        packaged: app.isPackaged,
        profilePath: app.getPath('userData'),
      })),
    );
    if (
      identity.packaged ||
      identity.productName !== 'Porcelain Dev' ||
      identity.profilePath !== profilePath
    )
      throw new Error(
        'Refused an app that is not the instance-owned, unpackaged Porcelain Dev',
      );
    const server = await ownerStatus(join(profilePath, 'server'));
    input.own?.(server.pid);
    const { environmentId } = await readServerHealth(server.address);
    const cli = join(
      repositoryRoot,
      '.agents/skills/desktop-verify/scripts/cli',
    );
    const command = (name: string) =>
      shellCommand([cli, name, '--instance', input.id]);
    const serverCommand = [
      process.execPath,
      join(repositoryRoot, 'scripts/server.ts'),
      '--data-directory',
      server.dataDirectory,
    ];
    const card = {
      instanceId: input.id,
      surface: 'desktop' as const,
      build: {
        ...buildIdentity(repositoryRoot),
        sourceFingerprint:
          input.sourceFingerprint ??
          buildFingerprint(repositoryRoot, desktopInputs, [
            dirname(fileURLToPath(import.meta.url)),
            join(repositoryRoot, '.agents/skills/verify-core'),
          ]),
        startedAt: new Date().toISOString(),
      },
      fixtures: {
        environmentId,
        projectId: '',
        worktreeId: '',
        repositoryPath,
        projectHome: repositoryPath,
      },
      serverUrl: server.address,
      webUrl: server.address,
      webSocketUrl: new URL('/api/live', server.address).href.replace(
        /^http/,
        'ws',
      ),
      requiredOrigin: { http: server.address, webSocket: server.address },
      ownerSocketPath: join(server.dataDirectory, 'server.sock'),
      serverDataDirectory: server.dataDirectory,
      credentialFiles: {
        remoteEncrypted: join(profilePath, 'credentials.enc'),
      },
      pairing: {
        command: shellCommand([
          ...serverCommand,
          'pair',
          'Desktop verification',
          '--address',
          server.address,
        ]),
      },
      evidenceDirectory: input.evidenceDirectory,
      statusCommand: command('status'),
      logsCommand: command('logs'),
      stopCommand: command('stop'),
      app: {
        productName: identity.productName,
        osName: process.platform,
        executablePath: electronExecutable(),
        bundlePath:
          process.platform === 'darwin'
            ? join(electronExecutable(), '../../..')
            : null,
        pid: app.pid,
        serverPid: server.pid,
        profilePath,
        stagedPath,
      },
      rendererUrl: page.url,
      rendererCdpEndpoint: `http://127.0.0.1:${port}`,
      electron: {
        launchOptionsFile,
        lifecycleEntryPoint:
          new URL('./start.ts', import.meta.url).pathname + '#startDesktop',
      },
      capabilities: {
        macOSOnly: [
          'Keychain credentials',
          'macOS menus and folder sheets',
          'macOS window transitions',
        ],
      },
    };
    return { electron, card, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
