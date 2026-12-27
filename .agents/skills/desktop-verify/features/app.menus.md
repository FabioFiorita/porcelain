---
selectors:
  - open-settings
  - open-project
  - close-tab
  - reopen-tab
  - go-back
  - 'Settings…'
  - togglefullscreen
  - 'This build updates by reinstalling; there is no update feed yet.'
tests:
  - apps/desktop/spec/e2e/menus.e2e.ts
  - apps/desktop/spec/e2e/folder-picker.e2e.ts
api: []
---

# app.menus

The Mac app's application menu: Porcelain (About, Settings… with ⌘,, Services, Hide, Quit), File (Open Project… with ⌘O, Reopen Closed Tab with ⇧⌘T, Close Tab with ⌘W, Close Window with ⇧⌘W), Edit, View, Go (Back with ⌘[, Forward with ⌘]), Window and Help (Porcelain Guide, Report a Problem).

## How to get to it (user POV)

- the menu bar, or the keys above

## Driving it with Electron

Preconditions: [surface baseline](README.md).

1. Through Computer Use, choose Porcelain Dev → Settings…, then repeat with ⌘,. Expect Settings, app version and the reinstall message under Computers → This computer.
2. In an in-process Electron journey, inspect `Menu.getApplicationMenu()` through `electron.evaluate`. View contains `resetZoom`, `zoomIn`, `zoomOut`, `togglefullscreen`; no `reload`, `forceReload` or `toggleDevTools`. Invoke `open-settings` and confirm Settings in `electron.window()`. Read both `document.title` and the native BrowserWindow `getTitle()`: global settings and computer detail use Settings — Porcelain, then closing Settings restores the workspace title. The hidden macOS title bar does not expose that text, so screenshots alone do not prove it.
3. Drive File → Open Project… and ⌘O through [folder picker](projects.folder-picker.md). An action sent before the renderer is ready must still open its destination.
4. Open two files and press ⌘W: the open tab closes. Continue until only Walkthrough is left; ⌘W then does nothing and the window stays. Press ⇧⌘T: the last closed tab returns to its place. Open Settings and press ⌘W: Settings closes and the tabs stay. When the page cannot answer, such as before it has loaded, ⌘W closes the window.
5. Open a file from the Walkthrough, press ⌘[ to go back and ⌘] to return.
6. Choose Help → Porcelain Guide, then Report a Problem: each opens its page in the default browser. In an Electron journey, replace `shell.openExternal` before invoking `open-guide` and `report-problem`, so no browser opens, and read the address it was given.

Automated coverage: `menus.e2e.ts`, `folder-picker.e2e.ts`.

## Gotchas

- Reload/Developer Tools are available only in an unpackaged Vite development run (`pnpm dev --desktop`); the verification app has neither.
- Native menu roles and keyboard dispatch require macOS.
