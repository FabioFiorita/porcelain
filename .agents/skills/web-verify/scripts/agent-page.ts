import { randomUUID } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { Schema } from 'effect';
import {
  consoleErrorText,
  DataRequests,
  DevTools,
  evaluateExpression,
  pageErrorText,
  type PageSession,
} from '../../verify-core/devtools.ts';
import { BrowserSession } from './agent-browser.ts';

export type SignedState = {
  readonly cookies: readonly unknown[];
  readonly origins: readonly unknown[];
};

type OpenOptions = {
  width: number;
  height: number;
  theme?: 'light' | 'dark';
  reducedMotion?: boolean;
  signed?: SignedState;
};

const networkIdleMs = 500;
const networkPollMs = 100;
const responseSchema = Schema.Struct({
  type: Schema.String,
  response: Schema.Struct({ status: Schema.Number, url: Schema.String }),
});
const frameTreeSchema = Schema.Struct({
  frameTree: Schema.Struct({ frame: Schema.Struct({ id: Schema.String }) }),
});

export class AgentPage {
  readonly browser: BrowserSession;
  readonly session: PageSession;
  readonly problems: string[] = [];
  private readonly devtools: DevTools;
  private readonly stateFile: string | undefined;
  private documentStatus: number | undefined;
  private readonly requests: DataRequests;

  private constructor(
    browser: BrowserSession,
    devtools: DevTools,
    session: PageSession,
    stateFile: string | undefined,
  ) {
    this.browser = browser;
    this.devtools = devtools;
    this.session = session;
    this.stateFile = stateFile;
    this.requests = new DataRequests(session);
    session.on('Runtime.exceptionThrown', (params) =>
      this.problems.push(`page error: ${pageErrorText(params)}`),
    );
    session.on('Runtime.consoleAPICalled', (params) => {
      const text = consoleErrorText(params);
      if (text !== undefined) this.problems.push(`console error: ${text}`);
    });
    session.on('Network.responseReceived', (params) => {
      const received = Schema.decodeUnknownSync(responseSchema)(params);
      if (received.type === 'Document')
        this.documentStatus = received.response.status;
    });
  }

  static async open(options: OpenOptions): Promise<AgentPage> {
    const stateFile =
      options.signed === undefined
        ? undefined
        : join(tmpdir(), `porcelain-state-${randomUUID()}.json`);
    if (stateFile !== undefined)
      await writeFile(stateFile, JSON.stringify(options.signed), {
        mode: 0o600,
      });
    const browser = new BrowserSession(
      `verify-${randomUUID().slice(0, 8)}`,
      stateFile === undefined ? [] : ['--state', stateFile],
    );
    try {
      await browser.run(['open', 'about:blank']);
      await browser.run([
        'set',
        'viewport',
        String(options.width),
        String(options.height),
      ]);
      const devtools = await DevTools.connect(
        (await browser.run(['get', 'cdp-url'])).trim(),
      );
      const session = await devtools.page(await browser.activeTarget());
      const page = new AgentPage(browser, devtools, session, stateFile);
      await session.send('Runtime.enable');
      await session.send('Network.enable');
      await session.send('Page.enable');
      await session.send('Emulation.setEmulatedMedia', {
        features: [
          ...(options.theme === undefined
            ? []
            : [{ name: 'prefers-color-scheme', value: options.theme }]),
          ...(options.reducedMotion
            ? [{ name: 'prefers-reduced-motion', value: 'reduce' }]
            : []),
        ],
      });
      return page;
    } catch (error) {
      await browser.close();
      if (stateFile !== undefined) await rm(stateFile, { force: true });
      throw error;
    }
  }

  async goto(url: string): Promise<number | undefined> {
    this.documentStatus = undefined;
    await this.browser.run(['open', url]);
    return this.documentStatus;
  }

  async evaluate<Argument, Result>(
    run: ((argument: Argument) => Result) | string,
    argument?: Argument,
  ): Promise<unknown> {
    const expression =
      typeof run === 'string'
        ? run
        : `(${String(run)})(${argument === undefined ? '' : JSON.stringify(argument)})`;
    return evaluateExpression(this.session, expression);
  }

  async url(): Promise<string> {
    return String(
      await this.evaluate(() => String(Reflect.get(globalThis, 'location'))),
    );
  }

  async waitForNetworkIdle(timeoutMs: number): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (this.requests.idleFor(networkIdleMs)) return true;
      await sleep(networkPollMs);
    }
    return false;
  }

  async setViewport(width: number, height: number) {
    await this.browser.run(['set', 'viewport', String(width), String(height)]);
  }

  async click(selector: string) {
    await this.browser.run(['click', selector]);
  }

  async setContent(html: string) {
    const { frameTree } = Schema.decodeUnknownSync(frameTreeSchema)(
      await this.session.send('Page.getFrameTree'),
    );
    await this.session.send('Page.setDocumentContent', {
      frameId: frameTree.frame.id,
      html,
    });
  }

  async screenshot(file: string, full = true) {
    await this.browser.run(['screenshot', ...(full ? ['--full'] : []), file]);
  }

  async close() {
    this.devtools.close();
    await this.browser.close();
    if (this.stateFile !== undefined) await rm(this.stateFile, { force: true });
  }
}
