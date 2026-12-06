import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Schema } from 'effect';
import type { BoardMap } from './board-maps.ts';
import { boardDiffOptions, type Theme } from './board-options.ts';
import { Refusal } from '../../verify-core/cli.ts';
import { firstLine } from './attempts.ts';
import { AgentPage, type SignedState } from './agent-page.ts';
import { pairedState, settledText, unavailablePage } from './browser.ts';
import {
  compareRoles,
  measureRoles,
  styleTable,
  type StyleRow,
} from './board-styles.ts';
import { registry, type WebInstance } from './instance.ts';
import type { BrowserDocument, BrowserHtmlElement } from './browser-dom.ts';

declare const document: BrowserDocument;
declare const HTMLElement: new () => BrowserHtmlElement;

type Capture = {
  width: number;
  theme: Theme;
  rows: StyleRow[];
  problems: string[];
};

async function boardPage(
  map: BoardMap,
  directory: string,
  theme: Theme,
): Promise<AgentPage> {
  const stem = map.html.replace(/\.html$/, '');
  const nativeDark = [map.dark, `${stem}-D.html`, `${stem}-dark.html`].find(
    (file) => file !== undefined && existsSync(join(directory, file)),
  );
  const file =
    theme === 'dark' && nativeDark !== undefined ? nativeDark : map.html;
  const page = await AgentPage.open({ width: 1440, height: 900, theme });
  try {
    await page.goto(pathToFileURL(join(directory, file)).href);
    if (theme === 'dark' && nativeDark === undefined) {
      const palette = join(directory, 'Narrative-desktop-dark.html');
      if (!existsSync(palette))
        throw new Refusal(
          'No dark sibling or Narrative-desktop-dark.html palette exists for this board.',
        );
      const source = await AgentPage.open({ width: 1440, height: 900 });
      try {
        await source.goto(pathToFileURL(palette).href);
        const tokens = Schema.decodeUnknownSync(
          Schema.Record(Schema.String, Schema.String),
        )(
          await source.evaluate(() => {
            const root = document.body.firstElementChild;
            if (!(root instanceof HTMLElement))
              throw new Error('The palette has no HTML root.');
            return Object.fromEntries(
              [...root.style]
                .filter((name) => name.startsWith('--'))
                .map((name) => [name, root.style.getPropertyValue(name)]),
            );
          }),
        );
        if (Object.keys(tokens).length === 0)
          throw new Refusal('The dark board palette contains no tokens.');
        await page.evaluate((palette: Record<string, string>) => {
          const root = document.body.firstElementChild;
          if (!(root instanceof HTMLElement))
            throw new Error('The board has no HTML root.');
          for (const [name, value] of Object.entries(palette))
            root.style.setProperty(name, value);
          root.style.colorScheme = 'dark';
        }, tokens);
      } finally {
        await source.close();
      }
    }
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    return page;
  } catch (error) {
    await page.close();
    throw error;
  }
}

async function capture(
  signed: SignedState,
  instance: WebInstance,
  options: ReturnType<typeof boardDiffOptions>,
  width: number,
  theme: Theme,
  folder: string,
): Promise<Capture> {
  const found: Capture = { width, theme, rows: [], problems: [] };
  let page: AgentPage | undefined;
  try {
    page = await AgentPage.open({
      signed,
      width,
      height: width < 768 ? 896 : 900,
      theme,
      reducedMotion: true,
    });
    const url = new URL(options.route, instance.detail.web);
    const status = await page.goto(url.href);
    if (status === undefined || status < 200 || status > 299)
      found.problems.push(`document HTTP ${status ?? 'no response'}`);
    if (!(await page.waitForNetworkIdle(20_000)))
      found.problems.push('network did not go idle within 20 s');
    const text = await settledText(page);
    if (!text?.trim())
      found.problems.push('page text is empty or did not settle');
    if ((await page.url()) !== url.href)
      found.problems.push(`route changed from ${url.pathname}${url.search}`);
    const unavailable = await unavailablePage(page);
    if (unavailable !== undefined)
      found.problems.push(`unavailable page: ${unavailable}`);
    const dark = await page.evaluate(
      () => [...document.querySelectorAll('html.dark')].length > 0,
    );
    if (dark !== (theme === 'dark'))
      found.problems.push(`${theme} theme did not apply`);
    await revealBoardRoles(page, options.board);
    const board = await boardPage(options.board, options.directory, theme);
    try {
      found.rows = compareRoles(
        await measureRoles(board, options.board.roles, 'board', width),
        await measureRoles(page, options.board.roles, 'app', width),
      );
      await board.screenshot(join(folder, `board-${theme}-${width}.png`));
      await page.screenshot(join(folder, `app-${theme}-${width}.png`));
    } finally {
      await board.close();
    }
    found.problems.push(...page.problems);
  } catch (error) {
    found.problems.push(firstLine(error));
  } finally {
    await page?.close();
  }
  return found;
}

export function firstVisible(selector: string): boolean {
  const element = [...document.querySelectorAll(selector)][0];
  if (element === undefined) return false;
  const box = element.getBoundingClientRect();
  return (
    box.width > 0 &&
    box.height > 0 &&
    element.checkVisibility({ checkOpacity: false, checkVisibilityCSS: true })
  );
}

export async function revealBoardRoles(
  page: AgentPage,
  map: Pick<BoardMap, 'reveal'>,
): Promise<void> {
  for (const action of map.reveal ?? []) {
    if ((await page.evaluate(firstVisible, action.target)) === true) continue;
    await page.browser.run(['find', 'first', action.trigger, 'click']);
    await page.browser.run([
      'wait',
      '--fn',
      `(${String(firstVisible)})(${JSON.stringify(action.target)})`,
    ]);
  }
}

export async function boardDiff(
  instance: WebInstance,
  args: readonly string[],
): Promise<string> {
  const options = boardDiffOptions(args);
  const redactor = registry.redactor(instance);
  const recorder = redactor.recorder();
  const record = await registry.evidence(instance).claim('board-diff', 'json');
  const folder = record.replace(/\.json$/, '');
  await mkdir(folder, { recursive: true, mode: 0o700 });
  const captures: Capture[] = [];
  const problems: string[] = [];
  try {
    const signed = await pairedState(instance, recorder, 'Board browser');
    for (const width of options.widths)
      for (const theme of options.themes)
        captures.push(
          await capture(signed, instance, options, width, theme, folder),
        );
  } catch (error) {
    problems.push(firstLine(error));
  }
  const mismatches = captures.flatMap((item) =>
    item.rows.filter((row) => !row.match),
  ).length;
  const failures =
    problems.length +
    captures.reduce((sum, item) => sum + item.problems.length, 0) +
    mismatches;
  const markdown = [
    `# Board comparison: ${options.name}`,
    '',
    `Route: \`${options.route}\``,
    '',
    'Tolerance: 0.5 px per length; 1 per RGB/alpha channel. Weight and icon presence must match exactly.',
    '',
    ...problems.map((problem) => `- ${problem}`),
    ...captures.flatMap((item) => [
      `## ${item.width} · ${item.theme}`,
      '',
      ...item.problems.map((problem) => `- ${problem}`),
      '',
      styleTable(item.rows),
      '',
    ]),
    `Result: ${failures === 0 ? 'PASS' : 'FAIL'} · ${mismatches} mismatched properties · ${failures - mismatches} capture problems.`,
    '',
  ].join('\n');
  const safe = (text: string) => {
    const clean = redactor.text(recorder.scrub(text));
    return recorder.leaks(clean) > 0
      ? 'Record withheld because a secret survived redaction.'
      : clean;
  };
  const index = join(folder, 'index.md');
  await writeFile(index, safe(markdown), { mode: 0o600 });
  await writeFile(
    record,
    safe(
      JSON.stringify(
        {
          instance: instance.id,
          fingerprint: instance.fingerprint,
          board: options.name,
          route: options.route,
          html: options.board.html,
          captures,
          problems,
          mismatches,
          pass: failures === 0,
          index,
        },
        null,
        2,
      ),
    ),
    { mode: 0o600 },
  );
  const output = `${safe(markdown)}\nindex ${index}\njson ${record}\n`;
  if (failures > 0) throw new Refusal(output);
  return output;
}
