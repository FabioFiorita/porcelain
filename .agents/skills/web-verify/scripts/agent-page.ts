import { randomUUID } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { Schema } from 'effect';
import {
  DataRequests,
  DevTools,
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
const evaluatedSchema = Schema.Struct({
  result: Schema.Struct({ value: Schema.optional(Schema.Unknown) }),
  exceptionDetails: Schema.optional(
    Schema.Struct({
      text: Schema.String,
      exception: Schema.optional(
        Schema.Struct({ description: Schema.optional(Schema.String) }),
      ),
    }),
  ),
});
const exceptionSchema = Schema.Struct({
  exceptionDetails: Schema.Struct({
    text: Schema.String,
    exception: Schema.optional(
      Schema.Struct({
        className: Schema.optional(Schema.String),
        description: Schema.optional(Schema.String),
        value: Schema.optional(Schema.Unknown),
      }),
    ),
  }),
});
const consoleSchema = Schema.Struct({
  type: Schema.String,
  args: Schema.Array(
    Schema.Struct({
      value: Schema.optional(Schema.Unknown),
      description: Schema.optional(Schema.String),
    }),
  ),
});
const responseSchema = Schema.Struct({
  type: Schema.String,
  response: Schema.Struct({ status: Schema.Number, url: Schema.String }),
});
const frameTreeSchema = Schema.Struct({
  frameTree: Schema.Struct({ frame: Schema.Struct({ id: Schema.String }) }),
});

function pageErrorText(params: unknown): string {
  const { exceptionDetails } =
    Schema.decodeUnknownSync(exceptionSchema)(params);
  const exception = exceptionDetails.exception;
  const first = exception?.description?.split('\n')[0];
  if (first === undefined)
    return exception?.value === undefined
      ? exceptionDetails.text
      : JSON.stringify(exception.value);
  const prefix = `${exception?.className ?? 'Error'}: `;
  return first.startsWith(prefix) ? first.slice(prefix.length) : first;
}

function consoleErrorText(params: unknown): string | undefined {
  const call = Schema.decodeUnknownSync(consoleSchema)(params);
  if (call.type !== 'error') return undefined;
  return call.args
    .map((arg) =>
      typeof arg.value === 'string'
        ? arg.value
        : (arg.description ?? String(arg.value)),
    )
    .join(' ');
}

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
    const reply = Schema.decodeUnknownSync(evaluatedSchema)(
      await this.session.send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      }),
    );
    if (reply.exceptionDetails !== undefined)
      throw new Error(
        reply.exceptionDetails.exception?.description?.split('\n')[0] ??
          reply.exceptionDetails.text,
      );
    return reply.result.value;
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
