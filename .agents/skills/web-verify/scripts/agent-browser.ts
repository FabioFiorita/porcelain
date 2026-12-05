import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Schema } from 'effect';

export const agentBrowser = fileURLToPath(
  new URL('../../node_modules/.bin/agent-browser', import.meta.url),
);
const run = promisify(execFile);
const tabsSchema = Schema.Struct({
  data: Schema.Struct({
    tabs: Schema.Array(
      Schema.Struct({ active: Schema.Boolean, targetId: Schema.String }),
    ),
  }),
});
const commandMs = 60_000;

export class BrowserSession {
  readonly name: string;
  private readonly launch: readonly string[];

  constructor(name: string, launch: readonly string[] = []) {
    this.name = name;
    this.launch = launch;
  }

  async run(args: readonly string[]): Promise<string> {
    try {
      const { stdout } = await run(
        agentBrowser,
        ['--session', this.name, ...this.launch, ...args],
        { timeout: commandMs, maxBuffer: 16 * 1024 ** 2 },
      );
      return stdout;
    } catch (error) {
      const detail =
        error instanceof Error && 'stderr' in error
          ? String(error.stderr).trim() || error.message
          : String(error);
      throw new Error(`agent-browser ${args.join(' ')} failed: ${detail}`, {
        cause: error,
      });
    }
  }

  async activeTarget(): Promise<string> {
    const { data } = Schema.decodeUnknownSync(tabsSchema)(
      JSON.parse(await this.run(['--json', 'tab', 'list'])),
    );
    const active = data.tabs.find((tab) => tab.active);
    if (active === undefined)
      throw new Error(`agent-browser session ${this.name} has no active tab`);
    return active.targetId;
  }

  async close(): Promise<void> {
    await this.run(['close']).catch(() => undefined);
  }
}

export function journeySteps(text: string): string[][] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map((line) => {
      const words: string[] = [];
      let word = '';
      let quote: string | undefined;
      let started = false;
      for (const character of line) {
        if (quote !== undefined) {
          if (character === quote) quote = undefined;
          else word += character;
        } else if (character === '"' || character === "'") {
          quote = character;
          started = true;
        } else if (character === ' ' || character === '\t') {
          if (started || word !== '') words.push(word);
          word = '';
          started = false;
        } else word += character;
      }
      if (quote !== undefined)
        throw new Error(`The journey line ${line} leaves a quote open.`);
      if (started || word !== '') words.push(word);
      return words;
    });
}
