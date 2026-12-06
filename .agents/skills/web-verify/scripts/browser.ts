import { randomUUID } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { Schema } from 'effect';
import { pairingLink } from '@porcelain/contracts/access';
import type { Recorder } from '@porcelain/server/kit/isolated-server';
import { issuedLink } from '../../verify-core/fixtures.ts';
import { BrowserSession } from './agent-browser.ts';
import type { AgentPage, SignedState } from './agent-page.ts';
import type { WebInstance } from './instance.ts';
import type { BrowserDocument, BrowserElement } from './browser-dom.ts';

declare const document: BrowserDocument;

const pairedMs = 30_000;
const settledMs = 15_000;
const stableReads = 3;
const readEveryMs = 200;
const signedSchema = Schema.Struct({
  cookies: Schema.Array(Schema.Unknown),
  origins: Schema.Array(Schema.Unknown),
});

export async function pairedState(
  instance: WebInstance,
  recorder: Recorder,
  label = 'Sweep browser',
): Promise<SignedState> {
  const file = join(instance.folder, `paired-${randomUUID().slice(0, 8)}.json`);
  try {
    await savePairedState(instance, recorder, label, file);
    return Schema.decodeUnknownSync(signedSchema)(
      JSON.parse(await readFile(file, 'utf8')),
    );
  } finally {
    await rm(file, { force: true });
  }
}

export async function savePairedState(
  instance: WebInstance,
  recorder: Recorder,
  label: string,
  file: string,
): Promise<void> {
  const grant = await issuedLink(
    instance.detail.manifest,
    label,
    false,
    recorder,
  );
  recorder.secret(grant.code);
  const browser = new BrowserSession(
    `pair-${instance.id}-${label.toLowerCase().replaceAll(' ', '-')}`,
  );
  try {
    await browser.run([
      'open',
      `${instance.detail.web}${pairingLink({ addresses: [''], code: grant.code, environmentId: grant.environmentId })}`,
    ]);
    await browser.run([
      'wait',
      '--fn',
      "location.pathname !== '/pair' && location.hash === ''",
      '--timeout',
      String(pairedMs),
    ]);
    await browser.run(['state', 'save', file]);
  } finally {
    await browser.close();
  }
}

export async function settledText(
  page: AgentPage,
): Promise<string | undefined> {
  const deadline = Date.now() + settledMs;
  let last: unknown;
  let unchanged = 0;
  while (Date.now() < deadline) {
    const now = await page.evaluate(async () => {
      await document.fonts.ready;
      return document.body.innerText;
    });
    unchanged = now === last ? unchanged + 1 : 0;
    last = now;
    if (unchanged >= stableReads && typeof now === 'string') return now;
    await sleep(readEveryMs);
  }
  return undefined;
}

const unavailableTitles = [
  'Page not found',
  'Computer unavailable',
  'Worktree not found',
  'Revision not found',
  'Could not display the workspace',
  'Review not found',
  'Could not display',
];

function readUnavailable(titles: readonly string[]): string | null {
  const visible = (element: BrowserElement) => {
    const box = element.getBoundingClientRect();
    return (
      box.width > 0 &&
      box.height > 0 &&
      element.checkVisibility({ checkOpacity: false, checkVisibilityCSS: true })
    );
  };
  const all = (selector: string) =>
    [...document.querySelectorAll(selector)].filter(visible);
  if (all('[data-unavailable-page="Computer unavailable"]').length > 0)
    return 'Computer unavailable';
  const notices = all('[data-slot="state-notice"]').map((notice) => {
    const first = [
      ...notice.querySelectorAll('h1, h2, h3, [role="heading"], p'),
    ][0];
    return {
      line: (first?.textContent ?? '').trim().replace(/\.$/u, ''),
      alert: notice.getAttribute('role') === 'alert',
    };
  });
  const titled = notices.find(({ line }) => titles.includes(line));
  if (titled) return titled.line;
  const failure = notices.find(({ alert }) => alert);
  if (failure) return failure.line || 'Could not display';
  const headings = all(
    'h1, h2, [role="heading"], [data-slot="breadcrumb-page"]',
  ).map((heading) => (heading.textContent ?? '').trim());
  return (
    headings.find((text) =>
      titles
        .filter(
          (title) =>
            title !== 'Page not found' && title !== 'Computer unavailable',
        )
        .includes(text),
    ) ?? null
  );
}

export async function unavailablePage(
  page: AgentPage,
): Promise<string | undefined> {
  const found = Schema.decodeUnknownSync(Schema.NullOr(Schema.String))(
    await page.evaluate(readUnavailable, unavailableTitles),
  );
  return found ?? undefined;
}
