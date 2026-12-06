import { Schema } from 'effect';
import type { ElectronMain } from '@porcelain/desktop/kit/electron-main';
import { type ChildProcess, spawn } from 'node:child_process';
import { DevTools, evaluateExpression } from '../../verify-core/devtools.ts';
import { freePort } from '../../verify-core/cli.ts';

const listSchema = Schema.Array(
  Schema.Struct({
    type: Schema.String,
    url: Schema.String,
    webSocketDebuggerUrl: Schema.String,
  }),
);
type Launch = {
  executablePath: string;
  args: string[];
  env: Record<string, string>;
  timeout: number;
};

async function targets(port: number) {
  const response = await fetch(`http://127.0.0.1:${port}/json/list`).catch(
    () => undefined,
  );
  if (response?.ok !== true) return [];
  return Schema.decodeUnknownSync(listSchema)(await response.json());
}

async function waitFor<T>(
  find: () => Promise<T | undefined>,
  timeoutMs: number,
  what: string,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const found = await find();
    if (found !== undefined) return found;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((done) => setTimeout(done, 100));
  }
}

export class RendererWindow {
  private readonly devtools: DevTools;
  readonly url: string;

  constructor(devtools: DevTools, url: string) {
    this.devtools = devtools;
    this.url = url;
  }

  evaluate<Argument, Result>(
    fn: (argument: Argument) => Result,
    argument?: Argument,
  ): Promise<unknown> {
    return evaluateExpression(
      this.devtools,
      `(${String(fn)})(${JSON.stringify(argument) ?? 'undefined'})`,
    );
  }

  close() {
    this.devtools.close();
  }
}

export class ElectronApp {
  readonly process: ChildProcess;
  private readonly main: DevTools;
  private readonly rendererPort: number;
  private readonly timeout: number;

  private constructor(
    child: ChildProcess,
    main: DevTools,
    rendererPort: number,
    timeout: number,
  ) {
    this.process = child;
    this.main = main;
    this.rendererPort = rendererPort;
    this.timeout = timeout;
  }

  static async launch(
    options: Launch,
    rendererPort: number,
    onStart: (child: ChildProcess) => void,
  ): Promise<ElectronApp> {
    const inspectPort = await freePort();
    const child = spawn(
      options.executablePath,
      [`--inspect=${inspectPort}`, ...options.args],
      { env: options.env, stdio: ['ignore', 'ignore', 'pipe'] },
    );
    onStart(child);
    const exited = new Promise<never>((_done, fail) =>
      child.once('close', (code, signal) =>
        fail(new Error(`Electron exited during launch: ${code}, ${signal}`)),
      ),
    );
    exited.catch(() => undefined);
    const socket = await Promise.race([
      waitFor(
        async () =>
          (await targets(inspectPort)).find((target) => target.type === 'node')
            ?.webSocketDebuggerUrl,
        options.timeout,
        'the Electron main-process inspector',
      ),
      exited,
    ]);
    const main = await DevTools.connect(socket);
    return new ElectronApp(child, main, rendererPort, options.timeout);
  }

  evaluate<Argument, Result>(
    fn: (electron: ElectronMain, argument: Argument) => Result,
    argument?: Argument,
  ): Promise<unknown> {
    return evaluateExpression(
      this.main,
      `(${String(fn)})(require('electron'), ${JSON.stringify(argument) ?? 'undefined'})`,
      true,
    );
  }

  async window(
    matches: (url: URL) => boolean = () => true,
  ): Promise<RendererWindow> {
    const target = await waitFor(
      async () =>
        (await targets(this.rendererPort)).find(
          (candidate) =>
            candidate.type === 'page' &&
            URL.canParse(candidate.url) &&
            matches(new URL(candidate.url)),
        ),
      this.timeout,
      'a Porcelain Dev window',
    );
    return new RendererWindow(
      await DevTools.connect(target.webSocketDebuggerUrl),
      target.url,
    );
  }

  close() {
    this.main.close();
  }
}
