import { Schema } from 'effect';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { MessageBoxOptions } from 'electron';
import { listAccessResponseSchema } from '@porcelain/contracts/access';
import {
  desktopWindowStateSchema,
  type DesktopBridge,
} from '@porcelain/contracts/desktop';
import {
  appRequest,
  expect,
  processAlive,
  responsePolicy,
  test,
  type DesktopApp,
  type Page,
} from './fixtures.ts';

type RendererElement = {
  querySelector(selector: string): RendererElement | null;
};
type RendererStyle = {
  readonly paddingLeft: string;
  readonly position: string;
  readonly inset: string;
  readonly width: string;
  readonly height: string;
  getPropertyValue(name: string): string;
};
declare const porcelainDesktop: DesktopBridge;
declare const document: {
  readonly cookie: string;
  querySelector(selector: string): RendererElement | null;
};
declare function getComputedStyle(element: RendererElement): RendererStyle;
declare function addEventListener(
  type: 'beforeunload',
  listener: (event: { preventDefault(): void }) => void,
): void;

async function openSmokeProject(page: Page, repository: string) {
  await appRequest(page, 'POST', '/api/projects', { path: repository });
  await page.reload();
  await expectSmokeProjectSelected(page);
}

async function expectSmokeProjectSelected(page: Page) {
  const project = page
    .getByRole('navigation', {
      name: 'Projects and worktrees',
      exact: true,
    })
    .getByRole('button', { name: /^main, desktop-smoke,/ });
  await expect(project).toBeVisible();
  await expect(project).toHaveAttribute('aria-current', 'page');
}

async function quitDuringRequestSetup(app: DesktopApp, path: string) {
  const marker = 'Porcelain e2e: quit during request setup';
  await app.electron.evaluate(
    ({ app, net }, { marker, path }) => {
      const quit = (url: string) => {
        if (new URL(url).pathname + new URL(url).search !== path) return;
        process.stderr.write(`${marker}\n`);
        app.quit();
      };
      const nativeRequest = net.request.bind(net);
      net.request = (...args: Parameters<typeof net.request>) => {
        const options = args[0];
        quit(typeof options === 'string' ? options : (options.url ?? ''));
        return nativeRequest(...args);
      };
    },
    { marker, path },
  );
  return marker;
}

function sidebarInset(page: Page) {
  return page.evaluate(() => {
    const header = document.querySelector('.desktop-sidebar-header');
    if (header === null || header === undefined)
      throw new Error('The sidebar header is missing');
    return getComputedStyle(header).paddingLeft;
  });
}

async function fullscreen(app: DesktopApp, value: boolean) {
  await app.electron.evaluate(({ BrowserWindow }, value) => {
    const view = BrowserWindow.getAllWindows()[0];
    if (view === undefined) throw new Error('The app window is missing');
    view.focus();
    view.setFullScreen(value);
  }, value);
  await expect
    .poll(() =>
      app.electron.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0]?.isFullScreen(),
      ),
    )
    .toBe(value);
}

async function maximize(app: DesktopApp) {
  await app.electron.evaluate(({ BrowserWindow }) => {
    const view = BrowserWindow.getAllWindows()[0];
    if (view === undefined) throw new Error('The app window is missing');
    view.maximize();
  });
  await expect
    .poll(() =>
      app.electron.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0]?.isMaximized(),
      ),
    )
    .toBe(true);
}

async function closeWindow(app: DesktopApp, page: Page) {
  const rendererClosed = page.waitForEvent('close');
  const remaining = await app.electron.evaluate(async ({ BrowserWindow }) => {
    const view = BrowserWindow.getAllWindows()[0];
    if (view === undefined) throw new Error('The app window is missing');
    await new Promise<void>((resolve) => {
      view.once('closed', resolve);
      view.close();
    });
    return BrowserWindow.getAllWindows().length;
  });
  await rendererClosed;
  expect(remaining).toBe(0);
}

const QUIT_QUESTION_MARKER = 'Porcelain e2e: quit question ';
const SAFE_QUIT_QUESTION =
  QUIT_QUESTION_MARKER +
  JSON.stringify({
    buttons: ['Keep editing', 'Quit without saving'],
    defaultId: 0,
    cancelId: 0,
  });

async function answerQuitQuestion(app: DesktopApp, response: 0 | 1) {
  await app.electron.evaluate(
    ({ dialog }, { marker, response }) => {
      dialog.showMessageBox = (_view: unknown, options?: MessageBoxOptions) => {
        process.stderr.write(
          marker +
            JSON.stringify({
              buttons: options?.buttons,
              defaultId: options?.defaultId,
              cancelId: options?.cancelId,
            }) +
            '\n',
        );
        return Promise.resolve({ response, checkboxChecked: false });
      };
    },
    { marker: QUIT_QUESTION_MARKER, response },
  );
}

async function openNotes(page: Page) {
  await page.keyboard.press('ControlOrMeta+p');
  await page
    .getByRole('combobox', { name: 'Find a file by name' })
    .fill('notes.txt');
  await page.getByRole('option', { name: 'notes.txt', exact: true }).click();
}

async function openNotesEditor(page: Page) {
  await openNotes(page);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const editor = page.getByRole('textbox', { name: 'notes.txt', exact: true });
  await expect(editor).toBeFocused();
  return editor;
}

test('Quit lets the editor keep a draft that could not be saved', async ({
  desktop,
}) => {
  const file = join(desktop.repository, 'notes.txt');
  await writeFile(file, 'Original note.\n');
  const app = await desktop.launch();
  const page = await app.window();
  await openSmokeProject(page, desktop.repository);
  const editor = await openNotesEditor(page);
  await page.keyboard.insertText('Keep my draft.\n');
  await writeFile(file, 'An outside edit.\n');
  await editor.press('ControlOrMeta+s');
  await expect(page.getByRole('alert')).toContainText(
    'Your draft is kept here.',
  );
  await expect(editor).toContainText('Keep my draft.');

  await answerQuitQuestion(app, 0);
  await app.electron.evaluate(({ app }) => app.quit());
  await expect.poll(() => app.output.join('')).toContain(SAFE_QUIT_QUESTION);
  await expect(editor).toContainText('Keep my draft.');
  expect(await readFile(file, 'utf8')).toBe('An outside edit.\n');
  await page.getByRole('button', { name: 'Reload', exact: true }).click();
  await expect(editor).toBeHidden();
  await app.quit();
  expect(app.output.join('').split(QUIT_QUESTION_MARKER)).toHaveLength(2);
});

test('Close Window lets the user keep or discard a conflicted draft', async ({
  desktop,
}) => {
  const file = join(desktop.repository, 'notes.txt');
  await writeFile(file, 'Original note.\n');
  const app = await desktop.launch();
  const page = await app.window();
  await openSmokeProject(page, desktop.repository);
  const editor = await openNotesEditor(page);
  await page.keyboard.insertText('Keep my draft.\n');
  await writeFile(file, 'An outside edit.\n');
  await editor.press('ControlOrMeta+s');
  await expect(page.getByRole('alert')).toContainText(
    'Your draft is kept here.',
  );

  const question = 'Porcelain e2e: close question ';
  await app.electron.evaluate(({ BrowserWindow, dialog }, marker) => {
    let response = 0;
    dialog.showMessageBoxSync = (
      _view: unknown,
      options?: MessageBoxOptions,
    ) => {
      process.stderr.write(
        marker +
          JSON.stringify({
            buttons: options?.buttons,
            defaultId: options?.defaultId,
            cancelId: options?.cancelId,
          }) +
          '\n',
      );
      return response++;
    };
    BrowserWindow.getAllWindows()[0]?.close();
  }, question);
  const safeQuestion =
    question +
    JSON.stringify({
      buttons: ['Keep editing', 'Close without saving'],
      defaultId: 0,
      cancelId: 0,
    });
  const questionCount = () =>
    app.output.join('').split(safeQuestion).length - 1;
  await expect.poll(questionCount).toBe(1);
  await expect(editor).toContainText('Keep my draft.');
  const closed = page.waitForEvent('close');
  await app.electron.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.close();
  });
  await closed;
  await expect.poll(questionCount).toBe(2);
  expect(await readFile(file, 'utf8')).toBe('An outside edit.\n');
});

test('Quit while the last window is closing drains the server', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  await app.window();
  await expect
    .poll(() => app.output.join(''))
    .toContain('Porcelain: renderer ready');
  const { pid } = await app.server();
  const child = app.electron.process();
  const requested = 'Porcelain e2e: Quit after renderer destruction';

  await app.electron.evaluate(({ app, BrowserWindow }, requested) => {
    const view = BrowserWindow.getAllWindows()[0];
    if (view === undefined) throw new Error('The app window is missing');
    view.webContents.once('destroyed', () => {
      process.stderr.write(`${requested}\n`);
      app.quit();
    });
    view.close();
  }, requested);

  await app.exited;
  expect(app.output.join('')).toContain(requested);
  expect(app.output.join('')).not.toContain('Object has been destroyed');
  expect(child.exitCode).toBe(0);
  expect(processAlive(pid)).toBe(false);
  expect(existsSync(join(app.serverData, 'server.sock'))).toBe(false);
  expect(
    await readFile(join(desktop.profile, 'logs', 'server.log'), 'utf8'),
  ).toContain('Porcelain server: closed\n');
});

test('Quit without saving closes an ordinary unsaved draft after confirmation', async ({
  desktop,
}) => {
  const file = join(desktop.repository, 'notes.txt');
  await writeFile(file, 'Original note.\n');
  const app = await desktop.launch();
  const page = await app.window();
  await openSmokeProject(page, desktop.repository);
  const editor = await openNotesEditor(page);
  await answerQuitQuestion(app, 1);
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.keyboard.insertText('An ordinary unsaved draft.\n');
  await page.clock.runFor(32);
  await expect(editor).toContainText('An ordinary unsaved draft.');
  expect(await readFile(file, 'utf8')).toBe('Original note.\n');

  await app.quit();
  expect(app.output.join('')).toContain(SAFE_QUIT_QUESTION);
  const reopened = await desktop.launch();
  const reopenedPage = await reopened.window();
  await expectSmokeProjectSelected(reopenedPage);
  await expect(
    reopenedPage.getByRole('tab', { name: 'Walkthrough', exact: true }),
  ).toBeVisible();
  await openNotes(reopenedPage);
  await expect(
    reopenedPage.getByRole('tabpanel', { name: 'notes.txt' }),
  ).toContainText('Original note.');
  expect(await readFile(file, 'utf8')).toBe('Original note.\n');
});

test('a link opens in the page that is showing and keeps an unsaved draft', async ({
  desktop,
}) => {
  const file = join(desktop.repository, 'notes.txt');
  await writeFile(file, 'Original note.\n');
  const linked = join(desktop.folder, 'linked');
  execFileSync(
    'git',
    ['-C', desktop.repository, 'worktree', 'add', '-b', 'linked', linked],
    { stdio: 'pipe' },
  );
  const app = await desktop.launch();
  const page = await app.window();
  await appRequest(page, 'POST', '/api/projects', { path: desktop.repository });
  await page.reload();
  const worktrees = page.getByRole('navigation', {
    name: 'Projects and worktrees',
    exact: true,
  });
  await worktrees
    .getByRole('button', { name: /^main, desktop-smoke,/ })
    .click();
  await expectSmokeProjectSelected(page);
  const started = page.url();
  const editor = await openNotesEditor(page);
  await page.keyboard.insertText('Keep my draft.\n');
  await writeFile(file, 'An outside edit.\n');
  await editor.press('ControlOrMeta+s');
  await expect(page.getByRole('alert')).toContainText(
    'Your draft is kept here.',
  );

  const link = `porcelain://open?path=${encodeURIComponent(linked)}`;
  expect(await desktop.launchSecondInstance(link)).toBe(0);
  const other = worktrees.getByRole('button', {
    name: /^linked, desktop-smoke,/,
  });
  await expect(other).toHaveAttribute('aria-current', 'page');
  expect(page.url().split('?')[0]).not.toBe(started.split('?')[0]);

  await app.clickMenu('go-back');
  await page.getByRole('button', { name: 'Resume edit', exact: true }).click();
  await expect(editor).toContainText('Keep my draft.');
  await answerQuitQuestion(app, 1);
  await app.quit();
  expect(app.output.join('')).toContain(SAFE_QUIT_QUESTION);
});

test('Walkthroughs that become ready while Porcelain is behind share one notification, and a click opens the newest', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  const page = await app.window();
  await openSmokeProject(page, desktop.repository);
  const place = new URL(page.url()).pathname;
  await app.electron.evaluate(({ BrowserWindow, Notification }) => {
    const view = BrowserWindow.getAllWindows()[0];
    if (view === undefined) throw new Error('The app window is missing');
    let focused = true;
    view.isFocused = () => focused;
    const visible = new Set<Electron.Notification>();
    Notification.prototype.show = function () {
      visible.add(this);
    };
    Notification.prototype.close = function () {
      visible.delete(this);
    };
    Reflect.set(view, 'porcelainNotices', {
      behind: () => {
        focused = false;
      },
      titles: () => [...visible].map((notice) => notice.title),
      click: () => [...visible].at(-1)?.emit('click'),
    });
  });
  const notices = (act: 'behind' | 'titles' | 'click') =>
    app.electron.evaluate(({ BrowserWindow }, act) => {
      const view = BrowserWindow.getAllWindows()[0];
      const held: unknown = view && Reflect.get(view, 'porcelainNotices');
      const run: unknown =
        typeof held === 'object' && held !== null
          ? Reflect.get(held, act)
          : undefined;
      const answer: unknown =
        typeof run === 'function' ? Reflect.apply(run, held, []) : undefined;
      return Array.isArray(answer) ? answer.map(String) : [];
    }, act);
  const ready = (route: string) =>
    page.evaluate((path) => porcelainDesktop.walkthroughReady(path), route);

  await ready(place);
  expect(await notices('titles')).toEqual([]);
  await notices('behind');
  await ready('https://example.test/');
  await ready('/settings/general');
  await expect
    .poll(() => notices('titles'))
    .toEqual(['A Walkthrough is ready']);
  await ready(`${place}?entry=review`);
  await expect
    .poll(() => notices('titles'))
    .toEqual(['2 Walkthroughs are ready']);
  await notices('click');
  await expect.poll(() => page.url()).toContain(`${place}?entry=review`);
  await app.quit();
});

test('Quit still completes when the renderer never answers the draft check', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  const page = await app.window();
  await openSmokeProject(page, desktop.repository);
  await answerQuitQuestion(app, 1);
  await app.electron.evaluate(({ BrowserWindow }) => {
    const view = BrowserWindow.getAllWindows()[0];
    if (!view) throw new Error('The app window is missing');
    const close = view.close.bind(view);
    view.close = () => undefined;
    view.webContents.executeJavaScript = () =>
      new Promise<boolean>((resolve) => {
        Reflect.set(view, 'porcelainReleaseQuitCheck', () => {
          view.close = close;
          resolve(true);
        });
      });
  });
  await app.electron.evaluate(({ app }) => app.quit());
  try {
    await expect
      .poll(() => app.output.join(''), { timeout: 5000 })
      .toContain(SAFE_QUIT_QUESTION);
  } finally {
    if (!app.output.join('').includes(SAFE_QUIT_QUESTION)) {
      await app.electron.evaluate(({ BrowserWindow }) => {
        const view = BrowserWindow.getAllWindows()[0];
        const release: unknown =
          view && Reflect.get(view, 'porcelainReleaseQuitCheck');
        if (typeof release === 'function') Reflect.apply(release, view, []);
      });
    }
  }
  await app.quit();
});

test('a page that crashes comes back at the same place, and quitting does not ask about edits it lost', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  const page = await app.window();
  await openSmokeProject(page, desktop.repository);
  const place = page.url();
  const timesReady = () =>
    app.output.join('').split('Porcelain: renderer ready').length - 1;
  const readyBefore = timesReady();
  await answerQuitQuestion(app, 0);
  await app.electron.evaluate(({ BrowserWindow }) => {
    const view = BrowserWindow.getAllWindows()[0];
    if (view === undefined) throw new Error('The app window is missing');
    view.webContents.forcefullyCrashRenderer();
  });
  await expect.poll(timesReady, { timeout: 15_000 }).toBe(readyBefore + 1);
  expect(
    await app.electron.evaluate(({ BrowserWindow }) => {
      const contents = BrowserWindow.getAllWindows()[0]?.webContents;
      return { crashed: contents?.isCrashed(), url: contents?.getURL() };
    }),
  ).toEqual({ crashed: false, url: place });
  await app.quit();
  expect(app.output.join('')).not.toContain(QUIT_QUESTION_MARKER);
  expect(
    await readFile(join(desktop.profile, 'logs', 'server.log'), 'utf8'),
  ).toContain('Porcelain: the page stopped (');
});

test('a server that stops offers to restart Porcelain', async ({ desktop }) => {
  const app = await desktop.launch();
  await app.window();
  await expect
    .poll(() => app.output.join(''))
    .toContain('Porcelain: renderer ready');
  await app.electron.evaluate(({ app, dialog }) => {
    dialog.showMessageBoxSync = (options: unknown) => {
      process.stderr.write(`Porcelain e2e: ${JSON.stringify(options)}\n`);
      return 0;
    };
    app.relaunch = () => {
      process.stderr.write('Porcelain e2e: relaunched\n');
    };
  });
  process.kill((await app.server()).pid, 'SIGKILL');
  await app.exited;
  const output = app.output.join('');
  expect(output).toContain('"buttons":["Restart Porcelain","Quit"]');
  expect(output).toContain('Porcelain e2e: relaunched');
});

test('the app serves its window from a private loopback server that refuses other callers and keeps its credential from the renderer', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  const page = await app.window();
  await expect
    .poll(() => app.output.join('').split('\n'))
    .toContain('Porcelain: renderer ready');
  const policy = (await responsePolicy(page, '/'))?.split('; ') ?? [];
  expect(policy).toContain("connect-src 'self' http: https: ws: wss:");
  expect(policy).toContainEqual(
    expect.stringMatching(/^script-src 'self' 'sha256-[A-Za-z0-9+/]{43}='$/),
  );
  expect(policy).toContain("media-src 'self' data: blob:");

  const server = await app.server();
  expect(new URL(server.address).hostname).toBe('127.0.0.1');
  expect((await fetch(`${server.address}/api/inventory`)).status).toBe(401);
  expect(
    (
      await fetch(`${server.address}/api/inventory`, {
        headers: { Authorization: 'Bearer wrong-desktop-secret' },
      })
    ).status,
  ).toBe(401);
  expect(
    await page.evaluate(() => ({
      cookies: document.cookie,
      bridge: 'porcelainDesktop' in globalThis,
      node: 'require' in globalThis,
      credential: 'credential' in porcelainDesktop,
    })),
  ).toEqual({ cookies: '', bridge: true, node: false, credential: false });
  expect(existsSync(join(app.serverData, 'inventory.sqlite'))).toBe(true);
  expect(app.errors).toEqual([]);
});

test('the sidebar leaves room for the traffic lights with its button clickable, and full screen drops the inset @macos', async ({
  desktop,
}, testInfo) => {
  const app = await desktop.launch();
  const page = await app.window();
  await openSmokeProject(page, desktop.repository);
  expect(
    await page.evaluate(() => {
      const header = document.querySelector('.desktop-sidebar-header');
      const region = header?.querySelector(':scope > .window-drag-region');
      const button = header?.querySelector('button');
      if (
        header === null ||
        header === undefined ||
        region === null ||
        region === undefined ||
        button === null ||
        button === undefined
      )
        throw new Error(
          'The sidebar header, its drag region and its button are missing',
        );
      const headerStyle = getComputedStyle(header);
      const regionStyle = getComputedStyle(region);
      return {
        inset: headerStyle.paddingLeft,
        drag: regionStyle.getPropertyValue('app-region'),
        regionCoversHeader:
          headerStyle.position === 'relative' &&
          regionStyle.position === 'absolute' &&
          regionStyle.inset === '0px' &&
          regionStyle.width === headerStyle.width &&
          regionStyle.height === headerStyle.height,
        buttonDrag: getComputedStyle(button).getPropertyValue('app-region'),
      };
    }),
  ).toEqual({
    inset: '82px',
    drag: 'drag',
    regionCoversHeader: true,
    buttonDrag: 'no-drag',
  });

  await fullscreen(app, true);
  await expect(page.locator('html')).toHaveClass(/desktop-fullscreen/);
  expect(await sidebarInset(page)).toBe('12px');
  await fullscreen(app, false);
  await expect(page.locator('html')).not.toHaveClass(/desktop-fullscreen/);
  expect(await sidebarInset(page)).toBe('82px');
  await page.screenshot({ path: testInfo.outputPath('window.png') });
  expect(app.errors).toEqual([]);
});

test('Quit persists the latest maximized window before closing it, even while its atomic save is pending @macos', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  const page = await app.window();
  await expect(
    page
      .getByRole('navigation', { name: 'Projects and worktrees', exact: true })
      .getByRole('button', { name: 'Open project', exact: true }),
  ).toBeVisible();
  const held = await app.holdWrite(join(app.profile, 'window.json'), 'rename');
  const unloadMarker = 'Porcelain e2e: page tried to prevent Quit';
  const dialogs: string[] = [];
  page.on('dialog', (dialog) => dialogs.push(dialog.type()));
  await page.evaluate(() =>
    addEventListener('beforeunload', (event) => event.preventDefault()),
  );
  const { pid } = await app.server();
  const bounds = await app.electron.evaluate(
    async ({ BrowserWindow }, unloadMarker) => {
      const view = BrowserWindow.getAllWindows()[0];
      if (view === undefined) throw new Error('The app window is missing');
      view.webContents.once('will-prevent-unload', () => {
        process.stderr.write(`${unloadMarker}\n`);
      });
      view.setBounds({ x: 40, y: 50, width: 980, height: 680 });
      return view.getNormalBounds();
    },
    unloadMarker,
  );
  await maximize(app);
  const quitting = app.quit();
  try {
    await expect
      .poll(() => app.output.join(''))
      .toContain('Porcelain: stopping server');
    await expect.poll(() => app.output.join('')).toContain(held.marker);
    expect(
      await app.electron.evaluate(
        ({ BrowserWindow }) => BrowserWindow.getAllWindows().length,
      ),
    ).toBe(1);
    expect(
      await app.electron.evaluate(({ BrowserWindow, ipcMain, nativeTheme }) => {
        const view = BrowserWindow.getAllWindows()[0];
        if (view === undefined) throw new Error('The app window is missing');
        const sender = {
          sender: view.webContents,
          senderFrame: view.webContents.mainFrame,
        };
        const appearance = nativeTheme.themeSource;
        ipcMain.emit(
          'porcelain:appearance',
          sender,
          appearance === 'dark' ? 'light' : 'dark',
        );
        ipcMain.emit('porcelain:actions-ready', sender);
        nativeTheme.emit('updated');
        return nativeTheme.themeSource === appearance;
      }),
    ).toBe(true);
  } finally {
    await held.release();
    await quitting;
  }
  expect(dialogs).toEqual(['beforeunload']);
  expect(app.output.join('')).toContain(unloadMarker);
  expect(
    Schema.decodeUnknownSync(desktopWindowStateSchema)(
      JSON.parse(await readFile(join(app.profile, 'window.json'), 'utf8')),
    ),
  ).toEqual({ bounds, maximized: true });
  expect(existsSync(join(app.serverData, 'server.sock'))).toBe(false);
  expect(processAlive(pid)).toBe(false);
  expect(app.errors).toEqual([]);
});

test('delayed events after destroying a restored maximized window do not throw, and Quit stops the server @macos', async ({
  desktop,
}) => {
  const first = await desktop.launch();
  await first.window();
  await maximize(first);
  await first.quit();
  const savedText = await readFile(
    join(desktop.profile, 'window.json'),
    'utf8',
  );
  const savedState = Schema.decodeUnknownSync(desktopWindowStateSchema)(
    JSON.parse(savedText),
  );
  expect(savedState.maximized).toBe(true);

  const app = await desktop.launch();
  await app.window();
  await expect
    .poll(() =>
      app.electron.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0]?.isMaximized(),
      ),
    )
    .toBe(true);
  const { pid } = await app.server();

  const delayed = await app.electron.evaluate(
    async ({ BrowserWindow, ipcMain, nativeTheme }) => {
      const view = BrowserWindow.getAllWindows()[0];
      if (view === undefined) throw new Error('The app window is missing');
      const contents = view.webContents;
      const sender = { sender: contents, senderFrame: contents.mainFrame };
      const appearance = nativeTheme.themeSource;
      const errors: string[] = [];
      view.prependOnceListener('closed', () => {
        for (const deliver of [
          () =>
            ipcMain.emit(
              'porcelain:appearance',
              sender,
              appearance === 'dark' ? 'light' : 'dark',
            ),
          () => ipcMain.emit('porcelain:actions-ready', sender),
          () => nativeTheme.emit('updated'),
        ]) {
          try {
            deliver();
          } catch (error) {
            errors.push(error instanceof Error ? error.message : String(error));
          }
        }
      });
      const closed = new Promise<void>((resolveClosed) =>
        view.once('closed', () => resolveClosed()),
      );
      view.close();
      await closed;

      for (const event of [
        'show',
        'hide',
        'minimize',
        'maximize',
        'unmaximize',
        'move',
        'resize',
        'restore',
        'enter-full-screen',
        'leave-full-screen',
        'ready-to-show',
      ]) {
        try {
          view.emit(event);
        } catch (error) {
          errors.push(error instanceof Error ? error.message : String(error));
        }
      }
      try {
        contents.emit('did-finish-load');
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error));
      }
      return {
        destroyed: view.isDestroyed(),
        appearanceUnchanged: nativeTheme.themeSource === appearance,
        errors,
      };
    },
  );
  expect(delayed).toEqual({
    destroyed: true,
    appearanceUnchanged: true,
    errors: [],
  });
  await app.quit();
  expect(existsSync(join(app.serverData, 'server.sock'))).toBe(false);
  expect(processAlive(pid)).toBe(false);
});

test('closing the last window keeps the same server, the Dock reopens the window, and Quit stops the server, removes its socket and keeps its log @macos', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  const page = await app.window();
  await openSmokeProject(page, desktop.repository);
  const { pid } = await app.server();

  await closeWindow(app, page);
  expect(app.electron.windows()).toHaveLength(0);
  expect((await app.server()).pid).toBe(pid);

  const reopened = app.nextWindow();
  await app.electron.evaluate(({ app: electronApp }) => {
    electronApp.emit('activate');
  });
  const reopenedPage = await reopened;
  await expectSmokeProjectSelected(reopenedPage);

  await app.quit();
  expect(existsSync(join(app.serverData, 'server.sock'))).toBe(false);
  expect(processAlive(pid)).toBe(false);
  expect(
    await readFile(join(desktop.profile, 'logs', 'server.log'), 'utf8'),
  ).toContain('Porcelain server: closed\n');
  expect(app.errors).toEqual([]);
});

test('a second instance reopens the primary window and exits without starting another server @macos', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  const page = await app.window();
  const { pid } = await app.server();
  await closeWindow(app, page);
  const reopened = app.nextWindow();
  expect(await desktop.launchSecondInstance()).toBe(0);
  await expect(
    (await reopened)
      .getByRole('navigation', { name: 'Projects and worktrees', exact: true })
      .getByRole('button', { name: 'Open project', exact: true }),
  ).toBeVisible();
  expect(app.electron.windows()).toHaveLength(1);
  expect((await app.server()).pid).toBe(pid);
  await app.quit();
  expect(processAlive(pid)).toBe(false);
  expect(app.errors).toEqual([]);
});

test('Quit drains server output and persists its log before letting the server exit', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  await app.window();
  const { pid } = await app.server();
  const log = join(app.profile, 'logs', 'server.log');
  const held = await app.holdWrite(log, 'appendFile');
  const quitting = app.quit();
  try {
    await expect.poll(() => app.output.join('')).toContain(held.marker);
    expect(existsSync(join(app.serverData, 'server.sock'))).toBe(false);
    expect(processAlive(pid)).toBe(true);
    expect(app.output.join('')).not.toContain('Porcelain server: exited');
  } finally {
    await held.release();
    await quitting;
  }
  expect(await readFile(log, 'utf8')).toContain('Porcelain server: closed\n');
  expect(app.output.join('')).toContain('Porcelain: server output persisted');
  expect(app.output.join('')).toContain('Porcelain server: exited 0');
  expect(processAlive(pid)).toBe(false);
  expect(app.errors).toEqual([]);
});

test('Quit during app request setup cancels forwarding without a main-process exception and stops the server', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  const page = await app.window();
  await expect(
    page
      .getByRole('navigation', { name: 'Projects and worktrees', exact: true })
      .getByRole('button', { name: 'Open project', exact: true }),
  ).toBeVisible();
  const { pid } = await app.server();
  const marker = 'Porcelain e2e: quit during request setup';
  const child = app.electron.process();
  await quitDuringRequestSetup(app, '/api/inventory?quit-during-setup=1');
  const request = page
    .evaluate(() => fetch('/api/inventory?quit-during-setup=1'))
    .catch((error: unknown) => {
      if (!(error instanceof Error) || !error.message.includes('closed'))
        throw error;
    });
  await expect.poll(() => app.output.join('')).toContain(marker);
  await app.quit();
  await request;
  expect(child.exitCode).toBe(0);
  expect(app.output.join('')).not.toContain('ReferenceError');
  expect(existsSync(join(app.serverData, 'server.sock'))).toBe(false);
  expect(processAlive(pid)).toBe(false);
});

test('Quit while reopening the window cancels its initial load without showing a failure dialog @macos', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  const page = await app.window();
  await expect(
    page
      .getByRole('navigation', { name: 'Projects and worktrees', exact: true })
      .getByRole('button', { name: 'Open project', exact: true }),
  ).toBeVisible();
  const { pid } = await app.server();
  const child = app.electron.process();
  await closeWindow(app, page);
  const marker = await quitDuringRequestSetup(app, '/');
  const activation = app.electron
    .evaluate(({ app }) => app.emit('activate'))
    .catch((error: unknown) => {
      if (!(error instanceof Error) || !error.message.includes('closed'))
        throw error;
    });
  await expect.poll(() => app.output.join('')).toContain(marker);
  await app.quit();
  await activation;
  expect(child.exitCode).toBe(0);
  expect(app.output.join('')).not.toContain('ERR_ABORTED');
  expect(app.output.join('')).not.toContain('ERR_FAILED');
  expect(app.output.join('')).not.toContain('ReferenceError');
  expect(existsSync(join(app.serverData, 'server.sock'))).toBe(false);
  expect(processAlive(pid)).toBe(false);
});

test('restarting restores the saved window bounds, the maximized window, the dark appearance and the opened project, without pairing a browser @macos', async ({
  desktop,
}) => {
  const app = await desktop.launch();
  const page = await app.window();
  await openSmokeProject(page, desktop.repository);
  await app.clickMenu('open-settings');
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await settings.getByRole('button', { name: 'General', exact: true }).click();
  await settings.getByRole('tab', { name: 'Dark', exact: true }).click();
  await expect(page.locator('.dark').first()).toBeAttached();
  await expect
    .poll(() =>
      app.electron.evaluate(({ nativeTheme }) => nativeTheme.themeSource),
    )
    .toBe('dark');
  await settings.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(settings).toBeHidden();

  const bounds = await app.electron.evaluate(({ BrowserWindow, screen }) => {
    const view = BrowserWindow.getAllWindows()[0];
    if (view === undefined) throw new Error('The app window is missing');
    const area = screen.getPrimaryDisplay().workArea;
    view.setBounds({
      x: area.x + 30,
      y: area.y + 30,
      width: 980,
      height: 680,
    });
    return view.getBounds();
  });
  await maximize(app);
  expect(app.errors).toEqual([]);
  await app.quit();

  const restarted = await desktop.launch();
  const restored = await restarted.window();
  await expectSmokeProjectSelected(restored);
  await expect
    .poll(() =>
      restarted.electron.evaluate(({ BrowserWindow }) => {
        const view = BrowserWindow.getAllWindows()[0];
        return {
          bounds: view?.getNormalBounds(),
          maximized: view?.isMaximized(),
        };
      }),
    )
    .toEqual({ bounds, maximized: true });
  await expect(restored.locator('.dark').first()).toBeAttached();
  await expect
    .poll(() =>
      restarted.electron.evaluate(({ nativeTheme }) => nativeTheme.themeSource),
    )
    .toBe('dark');
  expect(
    Schema.decodeUnknownSync(listAccessResponseSchema)(
      await restarted.askOwner('GET', '/access'),
    ).devices,
  ).toEqual([]);
  const { pid } = await restarted.server();
  await restarted.quit();
  expect(processAlive(pid)).toBe(false);
  expect(restarted.errors).toEqual([]);
});
