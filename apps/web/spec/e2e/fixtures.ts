import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
  expect,
  test as base,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { pairingLink } from '@porcelain/contracts/access';
import { createServer, type ViteDevServer } from 'vite-plus';
import {
  createFailures,
  failureMessage,
  type Failures,
} from '../kit/failures.ts';
import type { BrowserFailure, ServerName } from '../kit/protocol.ts';
import { serverReaders } from '../kit/readers.ts';
import { agentOn, projectHomeOn, sampleRepository } from '../kit/shapes.ts';
import { World } from '../kit/world.ts';
import { serverBuild } from './global-setup.ts';
import {
  capturePreviewRequests,
  failAppStart,
  failInventory,
  failSharingRead,
  failRemoteStatus,
  failRemoteRequests,
  waitForRemoteHealthFailure,
  waitForRemoteStatusFailure,
  failChangesRead,
  holdNextPost,
  holdPairingRestore,
  holdRemoteInventory,
  holdChangeCounts,
  liveRouter,
} from './network.ts';

export { expect };
export type { Page };

export function observeBrowserFailures(
  context: BrowserContext,
  observed: BrowserFailure[],
) {
  context.on('console', (message) => {
    if (message.type() === 'error' && message.args().length > 0)
      observed.push({ kind: 'console error', message: message.text() });
  });
  context.on('weberror', (failure) =>
    observed.push({
      kind: 'uncaught error',
      message: failure.error().message,
    }),
  );
}

declare const navigation: { entries(): { url: string | null }[] };
declare const location: { href: string };
declare const document: { hasFocus(): boolean };
declare function requestAnimationFrame(callback: () => void): number;
declare const window: {
  addEventListener(
    event: string,
    listener: () => void,
    options: { once: boolean },
  ): void;
  dispatchEvent(event: Event): boolean;
  __INSTANCE?: {
    getContainerElement():
      | {
          isConnected: boolean;
          getBoundingClientRect(): { width: number; height: number };
          querySelectorAll(selector: string): { length: number };
        }
      | undefined;
    getWindowSpecs(): { top: number; bottom: number };
    workerManager?: { getStats(): Record<string, string | number | boolean> };
  };
};

export type Shell = 'web' | 'desktop';

const webRoot = resolve(import.meta.dirname, '../..');
const repositoryRoot = resolve(webRoot, '../..');
const viteModes: Record<Shell, string> = { web: 'test', desktop: 'desktop' };
const appSource = '/src/';

async function transformApp(
  client: ViteDevServer['environments']['client'],
  url = `${appSource}main.tsx`,
  seen = new Set<string>(),
): Promise<void> {
  if (seen.has(url)) return;
  seen.add(url);
  await client.warmupRequest(url);
  const module = await client.moduleGraph.getModuleByUrl(url);
  if (module === undefined || module.type === 'css') return;
  await Promise.all(
    [...module.importedModules]
      .filter((imported) => imported.url.startsWith(appSource))
      .map((imported) => transformApp(client, imported.url, seen)),
  );
}

async function startVite(shell: Shell, cacheDir: string) {
  let target = 'http://127.0.0.1';
  const retarget: Array<(address: string) => void> = [];
  const vite: ViteDevServer = await createServer({
    configFile: join(webRoot, 'vite.config.ts'),
    root: webRoot,
    cacheDir,
    mode: viteModes[shell],
    logLevel: 'error',
    clearScreen: false,
    server: {
      host: '127.0.0.1',
      port: 0,
      strictPort: false,
      proxy: {
        '^/(api|review-summaries)(/|$)': {
          target,
          ws: true,
          configure(_proxy, options) {
            options.target = target;
            retarget.push((address) => {
              options.target = address;
            });
          },
        },
      },
    },
  });
  try {
    await vite.listen();
    await transformApp(vite.environments.client);
    const url = vite.resolvedUrls?.local[0];
    if (url === undefined) throw new Error('Vite printed no local address.');
    return {
      url,
      target(address: string) {
        target = address;
        for (const change of retarget) change(address);
      },
      close: () => vite.close(),
    };
  } catch (error) {
    await vite.close();
    throw error;
  }
}

type Vite = Awaited<ReturnType<typeof startVite>>;

type WorkerFixtures = { shell: Shell; vite: Vite };

function readersOf(world: World, server: ServerName) {
  return serverReaders({
    read: (request) => world.read({ ...request, server }),
    hits: () => world.hits(server),
  });
}

async function repositoryOf(world: World, server: ServerName) {
  return sampleRepository(
    (step) => world.repo(step, server),
    await world.fixture(server),
  );
}

function agentOf(world: World, server: ServerName) {
  return agentOn((step) => world.repo(step, server));
}

function projectHomeOf(world: World, server: ServerName) {
  return projectHomeOn((step) => world.projectHome(step, server));
}

async function appOf(page: Page, world: World, live: LiveFixture) {
  return {
    async link(installation: 'this' | 'another') {
      const issued = await world.pairingLink('Journey browser', 'this');
      return pairingLink({
        addresses: [''],
        code: issued.code,
        environmentId:
          installation === 'this' ? issued.environmentId : crypto.randomUUID(),
      });
    },
    async remoteLink(
      server: ServerName = 'remote',
      options: { trusted?: boolean } = {},
    ) {
      const issued = await world.pairingLink(
        'Remote computer',
        server,
        options.trusted ?? false,
      );
      return pairingLink({
        addresses: [issued.address],
        code: issued.code,
        environmentId: issued.environmentId,
      });
    },
    revokeDevice: (id: string, server: ServerName = 'remote') =>
      world.revokeDevice(id, server),
    async open(address: string) {
      await page.goto(address);
      return page;
    },
    async restoreEmptyTabLayout() {
      await page.evaluate(() => {
        const key = Object.keys(localStorage).find((candidate) =>
          candidate.startsWith('porcelain.tabs.'),
        );
        if (!key) throw new Error('The worktree tab layout was not saved.');
        localStorage.setItem(
          key,
          JSON.stringify({ panes: [{ tabs: [], pinned: [] }], saved: true }),
        );
      });
    },
    async reload() {
      await page.reload();
    },
    address() {
      const url = new URL(page.url());
      return { path: url.pathname, query: url.search, fragment: url.hash };
    },
    title: () => page.title(),
    previewColorScheme: (path: string) =>
      page
        .getByLabel(`${path} HTML preview`, { exact: true })
        .getAttribute('style'),
    async follow(address: string) {
      await page.goto(address);
    },
    holdPairingRestore: () => holdPairingRestore(page.context()),
    failAppStart: () => failAppStart(page.context()),
    async holdFileHighlighter() {
      let markRequested: () => void = () => {};
      const requested = new Promise<void>((resolve) => {
        markRequested = resolve;
      });
      let release: () => void = () => {};
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page
        .context()
        .route(/\/pierre-worker\.ts(?:\?|$)/, async (route) => {
          markRequested();
          await released;
          await route.fallback();
        });
      return { requested, release };
    },
    codeViewFrame: () =>
      page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
          }),
      ),
    async followPairingHash(address: string) {
      const changed = page.waitForEvent('console', {
        predicate: (message) => message.text() === 'Pairing hash delivered',
      });
      await page.evaluate(() => {
        window.addEventListener(
          'hashchange',
          () => console.info('Pairing hash delivered'),
          { once: true },
        );
      });
      await page.evaluate((address) => {
        location.href = address;
      }, address);
      await changed;
    },
    visited: () =>
      page.evaluate(() =>
        navigation
          .entries()
          .map((entry) => new URL(entry.url ?? '', location.href).pathname),
      ),
    failChangesRead: () => failChangesRead(page.context()),
    failSharingRead: () => failSharingRead(page.context()),
    foreground: () =>
      page.evaluate(() => {
        const original = Object.getOwnPropertyDescriptor(document, 'hasFocus');
        let focused = false;
        Object.defineProperty(document, 'hasFocus', {
          configurable: true,
          value: () => focused,
        });
        try {
          window.dispatchEvent(new Event('blur'));
          focused = true;
          window.dispatchEvent(new Event('focus'));
        } finally {
          if (original) Object.defineProperty(document, 'hasFocus', original);
          else Reflect.deleteProperty(document, 'hasFocus');
        }
      }),
    remoteStatusFailure: (link: string) =>
      waitForRemoteStatusFailure(page, new URL(link).origin),
    holdChangeCounts: () => holdChangeCounts(page.context()),
    holdRemoteInventory: (link: string) =>
      holdRemoteInventory(page.context(), new URL(link).origin),
    failRemoteStatus: (link: string) =>
      failRemoteStatus(page.context(), new URL(link).origin),
    async dropRemoteComputer(link: string) {
      const address = new URL(link);
      const restoreHttp = await failRemoteRequests(
        page.context(),
        address.origin,
      );
      const healthFailure = waitForRemoteHealthFailure(page, address.origin);
      live.drop(address.host);
      return {
        healthFailure,
        async restore() {
          await restoreHttp();
          live.restore(address.host);
        },
      };
    },
    async failSessionRestore() {
      const end = await failInventory(page.context());
      return {
        async end() {
          await end();
          await page.evaluate(() => window.dispatchEvent(new Event('online')));
        },
      };
    },
    async refuseNextFolderRead() {
      const checked = page.waitForResponse(
        (response) => new URL(response.url()).pathname === '/api/session',
      );
      await page.context().route(
        /\/api\/worktrees\/[^/]+\/directory/,
        (route) =>
          route.fulfill({
            status: 401,
            json: {
              statusCode: 401,
              error: 'Unauthorized',
              message: 'Authentication required',
            },
          }),
        { times: 1 },
      );
      return { checked: async () => (await checked).status() };
    },
    holdLive: () => live.hold(),
    summary: () =>
      page
        .getByRole('region', { name: 'Review walkthrough', exact: true })
        .getByTitle('Review summary', { exact: true })
        .contentFrame(),
  };
}

type LiveFixture = Awaited<ReturnType<typeof liveRouter>>;

type WatchedFailures = Failures & { reported: () => Promise<string[]> };

let running: WatchedFailures | undefined;

export function runningFailures(): WatchedFailures {
  if (running === undefined)
    throw new Error(
      'The automatic failures fixture watches every test; none is running.',
    );
  return running;
}

export type Repo = Awaited<ReturnType<typeof repositoryOf>>;

type TestFixtures = {
  serviceUpdateProfile: 'available' | 'ahead';
  world: World;
  observed: BrowserFailure[];
  live: LiveFixture;
  failures: WatchedFailures;
  server: ReturnType<typeof readersOf>;
  repo: Awaited<ReturnType<typeof repositoryOf>>;
  agent: ReturnType<typeof agentOf>;
  projectHome: ReturnType<typeof projectHomeOf>;
  codingTool: { install: () => ReturnType<World['codingTool']> };
  remote: {
    server: ReturnType<typeof readersOf>;
    repo: Awaited<ReturnType<typeof repositoryOf>>;
    agent: ReturnType<typeof agentOf>;
    projectHome: ReturnType<typeof projectHomeOf>;
  };
  fetchGate: {
    holdNextChangeDiff: () => ReturnType<LiveFixture['holdNextChangeDiff']>;
    holdNextPost: (ending: string) => ReturnType<typeof holdNextPost>;
  };
  previewRequests: Awaited<ReturnType<typeof capturePreviewRequests>>;
  app: Awaited<ReturnType<typeof appOf>>;
  pairedPage: Page;
  unpairedPage: Page;
};

export const test = base.extend<TestFixtures, WorkerFixtures>({
  serviceUpdateProfile: ['available', { option: true }],
  shell: ['web', { scope: 'worker', option: true }],
  vite: [
    async ({ shell }, use) => {
      const cacheRoot = await mkdtemp(
        join(temporaryRoot, 'porcelain-e2e-vite-'),
      );
      try {
        const vite = await startVite(
          shell,
          join(cacheRoot, 'node_modules/.vite'),
        );
        try {
          await use(vite);
        } finally {
          await vite.close();
        }
      } finally {
        await rm(cacheRoot, { recursive: true, force: true });
      }
    },
    { scope: 'worker' },
  ],
  baseURL: async ({ vite }, use) => {
    await use(vite.url);
  },
  world: async ({ vite, serviceUpdateProfile }, use, testInfo) => {
    const world = await World.start(
      repositoryRoot,
      serverBuild(),
      serviceUpdateProfile === 'ahead' ? 'service-ahead' : undefined,
    );
    vite.target(world.server.address);
    await use(world);
    await world.keepEvidence(testInfo.outputPath('server'));
    const stopped = await world.stop();
    if (stopped.length > 0)
      throw new Error(
        `The disposable servers did not stop: ${stopped.join('; ')}`,
      );
  },
  observed: async ({ context }, use) => {
    const observed: BrowserFailure[] = [];
    observeBrowserFailures(context, observed);
    await use(observed);
  },
  page: async ({ page, observed: _observed, live: _live }, use, testInfo) => {
    await use(page);
    if (testInfo.status === testInfo.expectedStatus) return;
    const closed = page.isClosed();
    const renderer = closed
      ? null
      : await page
          .evaluate(() => {
            const viewer = window.__INSTANCE;
            if (!viewer) return null;
            const container = viewer.getContainerElement();
            const bounds = container?.getBoundingClientRect();
            return {
              connected: container?.isConnected ?? false,
              bounds: bounds
                ? { width: bounds.width, height: bounds.height }
                : null,
              renderedFiles:
                container?.querySelectorAll('diffs-container').length ?? 0,
              window: viewer.getWindowSpecs(),
              workers: viewer.workerManager?.getStats() ?? null,
            };
          })
          .catch((error: unknown) => ({
            unavailable: error instanceof Error ? error.message : String(error),
          }));
    const path = testInfo.outputPath('code-viewer.json');
    await writeFile(
      path,
      JSON.stringify(
        {
          closed,
          workers: page
            .workers()
            .map((worker) => new URL(worker.url()).pathname),
          renderer,
        },
        null,
        2,
      ),
    );
    await testInfo.attach('code-viewer.json', {
      path,
      contentType: 'application/json',
    });
  },
  live: async ({ context }, use) => {
    const router = await liveRouter(context);
    await use(router);
    router.releaseHeld();
  },
  failures: [
    async ({ world, observed, live: _live }, use, testInfo) => {
      const failures = createFailures();
      const reported = async () =>
        failures.unexpected(observed, [
          ...(await world.hits('this')),
          ...(await world.hits('remote')),
        ]);
      const watched: WatchedFailures = { ...failures, reported };
      running = watched;
      await use(watched);
      running = undefined;
      const unexpected = await reported();
      if (unexpected.length > 0)
        throw new Error(failureMessage(testInfo.title, unexpected));
    },
    { auto: true },
  ],
  server: async ({ world }, use) => {
    await use(readersOf(world, 'this'));
  },
  repo: async ({ world }, use) => {
    await use(await repositoryOf(world, 'this'));
  },
  agent: async ({ world }, use) => {
    await use(agentOf(world, 'this'));
  },
  projectHome: async ({ world }, use) => {
    await use(projectHomeOf(world, 'this'));
  },
  codingTool: async ({ world }, use) => {
    await use({ install: () => world.codingTool() });
  },
  remote: async ({ world }, use) => {
    await use({
      server: readersOf(world, 'remote'),
      repo: await repositoryOf(world, 'remote'),
      agent: agentOf(world, 'remote'),
      projectHome: projectHomeOf(world, 'remote'),
    });
  },
  fetchGate: async ({ context, live, repo }, use) => {
    await use({
      holdNextChangeDiff: () => live.holdNextChangeDiff(repo.readme.path),
      holdNextPost: (ending) => holdNextPost(context, ending),
    });
  },
  previewRequests: async ({ context }, use) => {
    await use(await capturePreviewRequests(context));
  },
  app: async ({ page, world, live }, use) => {
    await use(await appOf(page, world, live));
  },
  pairedPage: async ({ app, page }, use) => {
    await app.open(await app.link('this'));
    await expect(
      page.getByRole('region', { name: 'Review content', exact: true }),
    ).toBeVisible();
    await use(page);
  },
  unpairedPage: async ({ app, page }, use) => {
    await app.open('/');
    await use(page);
  },
});

export async function keptEvidence(world: World): Promise<string> {
  const folder = await mkdtemp(join(temporaryRoot, 'porcelain-e2e-evidence-'));
  await world.keepEvidence(folder);
  const saved = [
    await readFile(join(folder, 'kit.json'), 'utf8'),
    await readFile(join(folder, 'server.json'), 'utf8'),
  ].join('\n');
  await rm(folder, { recursive: true, force: true });
  return saved;
}

export const serviceAheadTest = test.extend({ serviceUpdateProfile: 'ahead' });

export function documentTabGlyph(tab: {
  querySelector(selector: string): {
    innerHTML: string;
    getBoundingClientRect(): { width: number; height: number };
  } | null;
}) {
  const icon = tab.querySelector('svg');
  if (!icon) return '';
  const { width, height } = icon.getBoundingClientRect();
  return width > 0 && height > 0 ? icon.innerHTML : '';
}

export function paintedPage(page: Page) {
  return page.evaluate(() => ({
    ink: getComputedStyle(document.documentElement).color,
    text: document.body.innerText.trim(),
  }));
}
