import { externalLink } from '@porcelain/client/links/rules';
import { HELP_LINKS } from '@porcelain/client/preferences/rules';
import { NodeServices } from '@effect/platform-node';
import {
  Cause,
  Deferred,
  Effect,
  Exit,
  Fiber,
  ManagedRuntime,
  Option,
  Schema,
  Result,
  Scope,
} from 'effect';
import { LiveUpdatesApi } from '@porcelain/contracts/access';
import { workspaceRoute } from '@porcelain/contracts/projects';
import { HttpApiClient } from 'effect/http-api';
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  nativeTheme,
  net,
  powerMonitor,
  screen,
  safeStorage,
  session,
  shell,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type MessageBoxOptions,
} from 'electron';
import { join } from 'node:path';
import {
  desktopAppearanceSchema,
  desktopRouteSchema,
  DESKTOP_QUIT_CHECK_EVENT,
  type DesktopAction,
  type DesktopPowerState,
} from '@porcelain/contracts/desktop';
import { readLoginShellPath } from '@porcelain/agents/login-shell-path';
import { openWindowState } from './adapters/window-state.ts';
import {
  CredentialStorageError,
  openEncryptedCredentials,
} from './adapters/encrypted-credentials.ts';
import { readyNotifications } from './adapters/ready-notifications.ts';
import { openAppUpdate } from './adapters/app-update.ts';
import electronUpdater from 'electron-updater';
import { recordPageCrash } from './rules/page-crash.ts';
import { pageMenu } from './rules/page-menu.ts';
import { restoreWindowBounds } from './rules/window-bounds.ts';
import { registerDesktopScheme, serveDesktop } from './app-protocol.ts';
import { desktopSettings } from './settings.ts';
import { startLocalServer } from './server-host.ts';
import { DesktopError } from './errors/desktop-error.ts';
import { appDocument, desktopAddress } from './rules/navigation.ts';
import { liveAddress, liveSocketHeaders } from './rules/live-socket.ts';
import { trustedSender } from './rules/trusted-sender.ts';
import { rendererReadyLine } from './renderer-readiness.ts';
import { openLink, type OpenLink } from './rules/open-link.ts';
import { resolveOpenLink } from './adapters/open-target.ts';

registerDesktopScheme();
app.setAppLogsPath(
  process.platform === 'darwin'
    ? join(app.getPath('home'), 'Library/Logs', app.getName())
    : undefined,
);
const settings = desktopSettings(
  app.getPath('userData'),
  app.getPath('logs'),
  app.getAppPath(),
  process.resourcesPath,
  app.isPackaged,
);
app.setPath('userData', settings.profile);
let server: Effect.Success<ReturnType<typeof startLocalServer>> | undefined;
let window: BrowserWindow | undefined;
let checkingQuit = false;
let quitting = false;
let closed = false;
let actionsReady = false;
let started = false;
let pendingAction: DesktopAction | undefined;
const linkArgument = (argv: readonly string[]) =>
  argv.find((argument) => argument.startsWith('porcelain:'));
let pendingLink: OpenLink | undefined = openLink(
  linkArgument(process.argv.slice(1)) ?? '',
);
let stopServing: (() => void) | undefined;
const runtime = ManagedRuntime.make(NodeServices.layer);
const quit = Deferred.makeUnsafe<BrowserWindow | undefined>();
let savedWindow: Effect.Success<ReturnType<typeof openWindowState>>;
let credentials: Effect.Success<ReturnType<typeof openEncryptedCredentials>>;

function unsavedEditsQuestion(
  action: 'Close' | 'Quit',
  knownDraft: boolean,
): MessageBoxOptions {
  return {
    type: 'question',
    title: 'Unsaved changes',
    message: knownDraft
      ? 'You have unsaved edits.'
      : 'Some edits may be unsaved.',
    detail: 'Keep editing to save or copy your draft.',
    buttons: ['Keep editing', `${action} without saving`],
    defaultId: 0,
    cancelId: 0,
  };
}

function releaseUpdater() {
  const updater = electronUpdater.autoUpdater;
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = true;
  return updater;
}

const updater = settings.updateFeed ? releaseUpdater() : undefined;
let restartToUpdate: ((restarting: boolean) => void) | undefined;
const appUpdate = openAppUpdate(updater, (state) =>
  window?.webContents.send('porcelain:app-update-state', state),
);

function trusted(event: IpcMainEvent | IpcMainInvokeEvent): boolean {
  if (
    window === undefined ||
    window.isDestroyed() ||
    window.webContents.isDestroyed() ||
    event.sender.isDestroyed()
  )
    return false;
  return trustedSender(
    {
      contents: event.sender,
      frame: event.senderFrame,
      url: event.senderFrame?.url,
    },
    {
      contents: window.webContents,
      mainFrame: window.webContents.mainFrame,
    },
  );
}

function authorize(event: IpcMainInvokeEvent): void {
  if (!trusted(event)) throw new Error('Untrusted desktop request');
}

function windowBackground(): string {
  return nativeTheme.shouldUseDarkColors ? '#0a0a0b' : '#f6f6f7';
}

function updateWindowBackground(): void {
  if (!quitting && window !== undefined && !window.isDestroyed())
    window.setBackgroundColor(windowBackground());
}

function windowState(view: BrowserWindow) {
  return { bounds: view.getNormalBounds(), maximized: view.isMaximized() };
}

function openExternal(url: string): void {
  if (externalLink(url))
    runtime.runFork(
      Effect.tryPromise({
        try: () => shell.openExternal(url),
        catch: (cause) =>
          new DesktopError({
            message: cause instanceof Error ? cause.message : 'unknown failure',
            cause,
          }),
      }).pipe(
        Effect.catch((error) =>
          Effect.sync(() => {
            process.stderr.write(
              `Porcelain: could not open ${url}: ${error instanceof Error ? error.message : 'unknown failure'}\n`,
            );
          }),
        ),
      ),
    );
}

function failure(error: unknown) {
  if (quitting) return;
  process.stderr.write(
    `${error instanceof Error ? error.message : 'The local server failed'}\n`,
  );
  const title = 'Porcelain could not continue';
  const message =
    error instanceof Error ? error.message : 'The local server failed';
  if (!app.isReady()) dialog.showErrorBox(title, message);
  else if (
    dialog.showMessageBoxSync({
      type: 'error',
      message: title,
      detail: message,
      buttons: ['Restart Porcelain', 'Quit'],
      defaultId: 0,
      cancelId: 1,
    }) === 0
  )
    app.relaunch();
  app.quit();
}

let pageCrashes: number[] = [];
const recoverPage = Effect.fn('recoverPage')(function* (
  view: BrowserWindow,
  reason: string,
) {
  const crash = recordPageCrash(pageCrashes, Date.now());
  pageCrashes = crash.crashes;
  const line = `Porcelain: the page stopped (${reason})\n`;
  process.stderr.write(line);
  if (server !== undefined) yield* server.note(line);
  if (crash.next === 'ask') {
    const answer = yield* Effect.promise(() =>
      dialog.showMessageBox(view, {
        type: 'error',
        message: 'Porcelain keeps stopping',
        detail: 'The page stopped several times in the last minute.',
        buttons: ['Reload', 'Quit'],
        defaultId: 0,
        cancelId: 0,
      }),
    );
    if (answer.response === 1) {
      app.quit();
      return;
    }
  }
  if (!quitting && !view.isDestroyed()) view.webContents.reload();
});

const openWindow = Effect.fn('openWindow')(function* () {
  if (quitting || savedWindow === undefined) return;
  if (window !== undefined) {
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
    return;
  }
  const saved = yield* savedWindow.read();
  if (window !== undefined) return;
  const restored = restoreWindowBounds(
    saved,
    screen.getAllDisplays().map((display) => display.workArea),
    {
      width: settings.limits.desktop.minWidth,
      height: settings.limits.desktop.minHeight,
    },
  );
  const view = new BrowserWindow({
    width: settings.limits.desktop.windowWidth,
    height: settings.limits.desktop.windowHeight,
    minWidth: settings.limits.desktop.minWidth,
    minHeight: settings.limits.desktop.minHeight,
    ...(restored?.bounds ?? {}),
    title: 'Porcelain',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 24 },
    backgroundColor: windowBackground(),
    show: false,
    webPreferences: {
      preload: join(settings.packageRoot, 'desktop/preload.cjs'),
      additionalArguments: [
        `--porcelain-version=${app.getVersion()}`,
        ...(settings.updateFeed ? ['--porcelain-update-feed'] : []),
      ],
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });
  window = view;
  actionsReady = false;
  view.webContents.on(
    'did-start-navigation',
    (_event, _url, inPlace, mainFrame) => {
      if (mainFrame && !inPlace) actionsReady = false;
    },
  );
  const save = () => {
    if (!quitting && !view.isDestroyed() && !view.isFullScreen())
      runtime.runFork(savedWindow.schedule(windowState(view)));
  };
  let closingWindow = false;
  view.on('close', () => {
    closingWindow = true;
    if (!quitting) {
      save();
      runtime.runFork(savedWindow.flush());
    }
  });
  view.on('resize', save);
  view.on('move', save);
  view.on('maximize', save);
  view.on('unmaximize', save);
  const fullscreen = () => {
    if (!view.isDestroyed())
      view.webContents.send('porcelain:fullscreen', view.isFullScreen());
  };
  view.on('enter-full-screen', fullscreen);
  view.on('leave-full-screen', fullscreen);
  view.webContents.on('did-finish-load', fullscreen);
  const powerState = (state: DesktopPowerState) => {
    if (!view.isDestroyed() && !view.webContents.isDestroyed())
      view.webContents.send('porcelain:power-state', state);
  };
  const suspend = () => powerState('suspend');
  const resume = () => powerState('resume');
  powerMonitor.on('suspend', suspend);
  powerMonitor.on('resume', resume);
  if (restored?.maximized) view.maximize();
  view.once('closed', () => {
    powerMonitor.removeListener('suspend', suspend);
    powerMonitor.removeListener('resume', resume);
    view.removeAllListeners();
    window = undefined;
    actionsReady = false;
  });
  view.webContents.on('render-process-gone', (_event, { reason }) => {
    if (quitting || view.isDestroyed() || reason === 'clean-exit') return;
    actionsReady = false;
    runtime.runFork(recoverPage(view, reason));
  });
  if (server === undefined) view.show();
  else
    view.once('ready-to-show', () => {
      if (!quitting && !view.isDestroyed()) view.show();
    });
  view.webContents.session.setPermissionRequestHandler(
    (_contents, _permission, callback) => callback(false),
  );
  view.webContents.session.setPermissionCheckHandler(() => false);
  view.webContents.on('will-attach-webview', (event) => event.preventDefault());
  view.webContents.on('will-navigate', (event, url) => {
    if (appDocument(url)) return;
    event.preventDefault();
    openExternal(url);
  });
  view.webContents.on('will-redirect', (event, url) => {
    if (!appDocument(url)) event.preventDefault();
  });
  view.webContents.on('context-menu', (_event, params) => {
    const items = pageMenu(params, {
      correct: (word) => view.webContents.replaceMisspelling(word),
      learn: (word) =>
        view.webContents.session.addWordToSpellCheckerDictionary(word),
      copyLink: (url) => void clipboard.writeText(url),
      copyImage: () => view.webContents.copyImageAt(params.x, params.y),
    });
    if (items.length > 0) Menu.buildFromTemplate(items).popup({ window: view });
  });
  view.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: 'deny' };
  });
  view.webContents.on('will-prevent-unload', (event) => {
    if (quitting) {
      event.preventDefault();
    } else if (closingWindow) {
      closingWindow = false;
      if (
        dialog.showMessageBoxSync(view, unsavedEditsQuestion('Close', true)) ===
        1
      )
        event.preventDefault();
    }
  });
  if (server !== undefined) yield* loadPage(view);
});

const loadPage = Effect.fn('loadPage')((view: BrowserWindow) =>
  Effect.tryPromise(() => view.loadURL(desktopAddress)),
);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => {
  runtime.runFork(
    openWindow().pipe(
      Effect.catch((error) => Effect.sync(() => failure(error))),
    ),
  );
});
const openRoute = Effect.fn('openRoute')(function* (route: string) {
  yield* openWindow();
  const view = window;
  if (view === undefined || view.isDestroyed()) return;
  if (actionsReady && !view.webContents.isCrashed()) {
    view.webContents.send('porcelain:open', route);
    return;
  }
  yield* Effect.tryPromise(() =>
    view.loadURL(`${desktopAddress}${route}`),
  ).pipe(Effect.ignore);
});

const showLink = Effect.fn('showLink')(function* (link: OpenLink) {
  const local = server;
  if (!started || local === undefined) {
    pendingLink = link;
    return;
  }
  yield* openWindow();
  const target = yield* resolveOpenLink(link, local, (url, init) =>
    net.fetch(url, init),
  ).pipe(
    Effect.catch((error) =>
      Effect.gen(function* () {
        const view = window;
        if (view !== undefined && !view.isDestroyed())
          yield* Effect.promise(() =>
            dialog.showMessageBox(view, {
              type: 'info',
              message: 'Porcelain could not open that link',
              detail: error.message,
            }),
          );
        return undefined;
      }),
    ),
  );
  if (target !== undefined) yield* openRoute(workspaceRoute(target));
});

const ready = readyNotifications((route) => {
  runtime.runFork(
    openRoute(route).pipe(
      Effect.catch((error) => Effect.sync(() => failure(error))),
    ),
  );
});
app.on('browser-window-focus', () => ready.seen());

const receiveLink = Effect.fn('receiveLink')(
  function* (value: string) {
    const link = openLink(value);
    if (link !== undefined) return yield* showLink(link);
    process.stderr.write('Porcelain: ignored a link it does not open\n');
    yield* openWindow();
  },
  Effect.catch((error) => Effect.sync(() => failure(error))),
);

app.on('open-url', (event, url) => {
  event.preventDefault();
  runtime.runFork(receiveLink(url));
});
app.on('second-instance', (_event, argv) => {
  const link = linkArgument(argv);
  runtime.runFork(
    link === undefined
      ? openWindow().pipe(
          Effect.catch((error) => Effect.sync(() => failure(error))),
        )
      : receiveLink(link),
  );
});
function beginQuit(unresponsiveWindow?: BrowserWindow) {
  if (quitting) return;
  quitting = true;
  process.stderr.write('Porcelain: stopping server\n');
  const views = BrowserWindow.getAllWindows();
  for (const view of views) {
    if (!view.isFullScreen() && savedWindow !== undefined)
      runtime.runFork(savedWindow.schedule(windowState(view)));
  }
  Deferred.doneUnsafe(quit, Effect.succeed(unresponsiveWindow));
}

const installAndRestart = Effect.fn('Desktop.installAndRestart')(function* (
  feed: ReturnType<typeof releaseUpdater>,
) {
  feed.once('error', () => app.quit());
  feed.quitAndInstall();
  yield* Effect.sleep('30 seconds');
  app.quit();
});

const confirmQuit = Effect.fn('Desktop.confirmQuit')(function* (
  view: BrowserWindow,
) {
  const contents = view.webContents;
  const rendererGone = Effect.callback<void>((resume) => {
    const gone = () => resume(Effect.void);
    contents.once('render-process-gone', gone);
    return Effect.sync(() => {
      contents.removeListener('render-process-gone', gone);
    });
  });
  const allowed: unknown = yield* Effect.tryPromise(() =>
    contents.executeJavaScript(
      `dispatchEvent(new Event(${JSON.stringify(DESKTOP_QUIT_CHECK_EVENT)}, { cancelable: true }))`,
    ),
  ).pipe(
    Effect.raceFirst(rendererGone),
    Effect.timeout('2 seconds'),
    Effect.orElseSucceed(() => undefined),
  );
  if (allowed === true || view.isDestroyed()) return { confirmed: true };
  const answer = yield* Effect.promise(() =>
    dialog.showMessageBox(
      view,
      unsavedEditsQuestion('Quit', allowed === false),
    ),
  );
  return {
    confirmed: answer.response === 1,
    unresponsiveWindow: allowed === false ? undefined : view,
  };
});

app.on('before-quit', (event) => {
  if (closed) return;
  event.preventDefault();
  if (quitting) return;
  const view = window;
  if (
    !view ||
    !actionsReady ||
    view.isDestroyed() ||
    view.webContents.isDestroyed() ||
    !appDocument(view.webContents.getURL())
  ) {
    beginQuit();
    return;
  }
  if (checkingQuit) return;
  checkingQuit = true;
  runtime.runFork(
    confirmQuit(view).pipe(
      Effect.tap(({ confirmed, unresponsiveWindow }) =>
        Effect.sync(() => {
          if (confirmed) beginQuit(unresponsiveWindow);
          else restartToUpdate?.(false);
        }),
      ),
      Effect.ensuring(
        Effect.sync(() => {
          checkingQuit = false;
        }),
      ),
    ),
  );
});

const dispatch = Effect.fn('dispatch')(
  function* (action: DesktopAction) {
    if (!started) {
      pendingAction = action;
      return;
    }
    yield* openWindow();
    if (actionsReady) window?.webContents.send('porcelain:action', action);
    else pendingAction = action;
  },
  Effect.catch((error) => Effect.sync(() => failure(error))),
);

function tellOpenPage(action: DesktopAction): boolean {
  if (!window || !actionsReady || window.webContents.isCrashed()) return false;
  window.webContents.send('porcelain:action', action);
  return true;
}

const start = Effect.fn('start')(function* () {
  const shellPath = yield* Effect.forkChild(readLoginShellPath());
  yield* Effect.tryPromise(() => app.whenReady());
  ipcMain.handle('porcelain:pick-project-folder', (event) =>
    runtime.runPromise(
      Effect.gen(function* () {
        authorize(event);
        const owner = window;
        if (owner === undefined)
          return yield* Effect.die(new Error('The app window is unavailable'));
        const selected = yield* Effect.tryPromise(() =>
          dialog.showOpenDialog(owner, {
            title: 'Open project',
            buttonLabel: 'Open project',
            defaultPath: settings.projectHome,
            properties: ['openDirectory'],
          }),
        );
        return selected.canceled ? null : (selected.filePaths[0] ?? null);
      }),
    ),
  );
  ipcMain.handle('porcelain:credentials-read', (event) => {
    authorize(event);
    return runtime.runPromise(credentials.read());
  });
  ipcMain.handle('porcelain:credentials-write', (event, value: unknown) => {
    authorize(event);
    if (typeof value !== 'string')
      throw new Error('Credentials must be a string');
    return runtime.runPromise(credentials.write(value));
  });
  ipcMain.handle('porcelain:credentials-clear', (event) => {
    authorize(event);
    return runtime.runPromise(credentials.clear());
  });
  ipcMain.handle('porcelain:app-update-check', (event) => {
    authorize(event);
    return runtime.runPromise(appUpdate.check());
  });
  ipcMain.handle('porcelain:app-update-install', (event) => {
    authorize(event);
    return runtime.runPromise(
      appUpdate.install(
        Effect.callback<boolean>((resume) => {
          restartToUpdate = (restarting) => {
            restartToUpdate = undefined;
            resume(Effect.succeed(restarting));
          };
          app.quit();
        }),
      ),
    );
  });
  ipcMain.on('porcelain:app-update-watch', (event) => {
    if (trusted(event))
      event.sender.send('porcelain:app-update-state', appUpdate.read());
  });
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'Porcelain',
        submenu: [
          { role: 'about' },
          { type: 'separator' },
          {
            id: 'open-settings',
            label: 'Settings…',
            accelerator: 'CommandOrControl+,',
            click: () => {
              runtime.runFork(dispatch('open-settings'));
            },
          },
          { type: 'separator' },
          { role: 'services' },
          { type: 'separator' },
          { role: 'hide' },
          { role: 'hideOthers' },
          { role: 'unhide' },
          { type: 'separator' },
          { role: 'quit' },
        ],
      },
      {
        label: 'File',
        submenu: [
          {
            id: 'open-project',
            label: 'Open Project…',
            accelerator: 'CommandOrControl+O',
            click: () => {
              runtime.runFork(dispatch('open-project'));
            },
          },
          {
            id: 'reopen-tab',
            label: 'Reopen Closed Tab',
            accelerator: 'Shift+CommandOrControl+T',
            click: () => {
              tellOpenPage('reopen-tab');
            },
          },
          { type: 'separator' },
          {
            id: 'close-tab',
            label: 'Close Tab',
            accelerator: 'CommandOrControl+W',
            click: () => {
              if (!tellOpenPage('close-tab')) window?.close();
            },
          },
          {
            id: 'close-window',
            label: 'Close Window',
            accelerator: 'Shift+CommandOrControl+W',
            click: () => window?.close(),
          },
        ],
      },
      { role: 'editMenu' },
      settings.development === undefined
        ? {
            label: 'View',
            submenu: [
              { role: 'resetZoom' },
              { role: 'zoomIn' },
              { role: 'zoomOut' },
              { type: 'separator' },
              { role: 'togglefullscreen' },
            ],
          }
        : { role: 'viewMenu' },
      {
        label: 'Go',
        submenu: [
          {
            id: 'go-back',
            label: 'Back',
            accelerator: 'CommandOrControl+[',
            click: () => window?.webContents.navigationHistory.goBack(),
          },
          {
            id: 'go-forward',
            label: 'Forward',
            accelerator: 'CommandOrControl+]',
            click: () => window?.webContents.navigationHistory.goForward(),
          },
        ],
      },
      { role: 'windowMenu' },
      {
        role: 'help',
        submenu: [
          {
            id: 'open-guide',
            label: 'Porcelain Guide',
            click: () => {
              openExternal(HELP_LINKS.guide);
            },
          },
          {
            id: 'report-problem',
            label: 'Report a Problem',
            click: () => {
              openExternal(HELP_LINKS.report);
            },
          },
        ],
      },
    ]),
  );
  yield* openWindow();
  process.env.PATH = yield* Fiber.join(shellPath);
  server = yield* startLocalServer(settings);
  yield* server.watch(() => {
    if (!quitting)
      failure(new Error('The Porcelain server stopped unexpectedly'));
  });
  stopServing = serveDesktop(server, settings.development);
  const live = liveAddress(
    server.address,
    HttpApiClient.urlBuilder(LiveUpdatesApi).live.liveUpdates({ query: {} }),
  );
  ipcMain.on('porcelain:live-address', (event) => {
    event.returnValue = trusted(event) ? live : '';
  });
  session.defaultSession.webRequest.onBeforeSendHeaders(
    {
      urls: [live],
    },
    (details, callback) => {
      const requestHeaders =
        server &&
        liveSocketHeaders(
          {
            url: details.url,
            contentsId: details.webContentsId,
            frame: details.frame,
            initiatorOrigin: details.initiatorOrigin,
            headers: details.requestHeaders,
          },
          window && {
            contentsId: window.webContents.id,
            mainFrame: window.webContents.mainFrame,
            url: window.webContents.getURL(),
          },
          {
            ...server,
            livePath: HttpApiClient.urlBuilder(LiveUpdatesApi).live.liveUpdates(
              { query: {} },
            ),
          },
        );
      callback(
        requestHeaders === undefined ? { cancel: true } : { requestHeaders },
      );
    },
  );
  ipcMain.on('porcelain:appearance', (event, value: unknown) => {
    const appearance = Schema.decodeUnknownResult(desktopAppearanceSchema)(
      value,
    );
    if (quitting || !trusted(event) || !Result.isSuccess(appearance)) return;
    nativeTheme.themeSource = appearance.success;
    updateWindowBackground();
  });
  ipcMain.on('porcelain:walkthrough-ready', (event, value: unknown) => {
    const route = Schema.decodeUnknownResult(desktopRouteSchema)(value);
    if (quitting || !trusted(event) || !Result.isSuccess(route)) return;
    if (window?.isFocused() !== true) ready.add(route.success);
  });
  ipcMain.on('porcelain:actions-ready', (event) => {
    if (quitting || window === undefined || !trusted(event)) return;
    if (!actionsReady) process.stderr.write(`${rendererReadyLine}\n`);
    actionsReady = true;
    if (pendingAction !== undefined) {
      window.webContents.send('porcelain:action', pendingAction);
      pendingAction = undefined;
    }
  });
  nativeTheme.on('updated', updateWindowBackground);
  if (window === undefined) yield* openWindow();
  else yield* loadPage(window);
  started = true;
  if (actionsReady && pendingAction !== undefined) {
    window?.webContents.send('porcelain:action', pendingAction);
    pendingAction = undefined;
  }
  if (settings.updateFeed) {
    runtime.runFork(
      appUpdate.refresh().pipe(Effect.delay('6 hours'), Effect.forever),
    );
    powerMonitor.on('resume', () => {
      runtime.runFork(appUpdate.refresh().pipe(Effect.delay('1 minute')));
    });
  }
  const link = pendingLink;
  pendingLink = undefined;
  if (link !== undefined)
    yield* showLink(link).pipe(
      Effect.catch((error) => Effect.sync(() => failure(error))),
    );
});

if (!app.requestSingleInstanceLock()) {
  closed = true;
  app.quit();
} else {
  runtime.runFork(
    Effect.gen(function* () {
      savedWindow = yield* openWindowState(
        settings.profile,
        settings.limits.desktop.windowStateSaveMs,
      );
      credentials = yield* openEncryptedCredentials(settings.profile, {
        available: () =>
          Effect.tryPromise({
            try: () => safeStorage.isAsyncEncryptionAvailable(),
            catch: (cause) =>
              new CredentialStorageError({
                message:
                  cause instanceof Error
                    ? cause.message
                    : 'Encrypted credential storage failed',
                cause,
              }),
          }).pipe(
            Effect.map(
              (available) =>
                available &&
                (process.platform !== 'linux' ||
                  safeStorage.getSelectedStorageBackend() !== 'basic_text'),
            ),
          ),
        encrypt: (value) =>
          Effect.tryPromise({
            try: () => safeStorage.encryptStringAsync(value),
            catch: (cause) =>
              new CredentialStorageError({
                message:
                  cause instanceof Error
                    ? cause.message
                    : 'Encrypted credential storage failed',
                cause,
              }),
          }),
        decrypt: (value) =>
          Effect.tryPromise({
            try: () => safeStorage.decryptStringAsync(value),
            catch: (cause) =>
              new CredentialStorageError({
                message:
                  cause instanceof Error
                    ? cause.message
                    : 'Encrypted credential storage failed',
                cause,
              }),
          }).pipe(
            Effect.map((decrypted) => ({
              value: decrypted.result,
              reEncrypt: decrypted.shouldReEncrypt,
            })),
          ),
      });
      const serverScope = yield* Scope.make();
      yield* Effect.addFinalizer(() =>
        Effect.gen(function* () {
          yield* savedWindow.flush();
          const request = yield* Deferred.poll(quit);
          const unresponsiveWindow = Option.isSome(request)
            ? yield* request.value
            : undefined;
          yield* Effect.all(
            BrowserWindow.getAllWindows().map((view) =>
              Effect.callback<void>((resume) => {
                if (view.isDestroyed()) {
                  resume(Effect.void);
                  return;
                }
                view.once('closed', () => resume(Effect.void));
                if (view === unresponsiveWindow) view.destroy();
                else view.close();
              }),
            ),
            { concurrency: 'unbounded' },
          );
          stopServing?.();
          yield* Scope.close(serverScope, Exit.void);
        }),
      );
      yield* start().pipe(
        Scope.provide(serverScope),
        Effect.raceFirst(Deferred.await(quit)),
      );
      yield* Deferred.await(quit);
    }).pipe(
      Effect.scoped,
      Effect.catchCause((cause) =>
        Effect.sync(() => {
          const error = Cause.squash(cause);
          if (quitting)
            process.stderr.write(
              `${error instanceof Error ? error.message : Cause.pretty(cause)}\n`,
            );
          else failure(error);
        }),
      ),
      Effect.ensuring(
        Effect.suspend(() => {
          if (!quitting) return Effect.void;
          closed = true;
          process.stderr.write('Porcelain: server stopped, exiting app\n');
          return restartToUpdate !== undefined && updater !== undefined
            ? installAndRestart(updater)
            : Effect.sync(() => app.quit());
        }),
      ),
    ),
  );
}
