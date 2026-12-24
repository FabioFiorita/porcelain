# Electron main process

A CDP renderer connection does not expose Electron's main process. For menus, BrowserWindow and bridge journeys, run an in-process script from this checkout and import `startDesktop` from `.agents/skills/desktop-verify/scripts/start.ts`. It returns `{ electron, card, stop }`. `electron.evaluate(({ app, BrowserWindow }, arg) => …, arg)` runs a typed function in the main process over its Node inspector and returns the JSON result; `electron.window(url => …)` waits for a renderer window and returns one whose `evaluate` runs in that page; `electron.process` is the app's child process.

```ts
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const evidenceDirectory = await mkdtemp(
  join(tmpdir(), 'porcelain-desktop-evidence-'),
);
const opened = await startDesktop({
  id: '1234abcd',
  evidenceDirectory,
});
try {
  const windows = await opened.electron.evaluate(
    ({ BrowserWindow }) => BrowserWindow.getAllWindows().length,
  );
} finally {
  await opened.stop();
}
```

The lifecycle owns its temporary workspace, including the staged app, profile and launch-options file; a confirmed stop removes them together. The caller chooses and retains the separate evidence directory. The CLI supervisor calls this same entry point. The in-process caller owns `stop()`; its card's CLI stop/status commands belong to registered CLI instances only. Read `electron.process` if the journey needs its exit code. Do not re-launch from the options file while the instance is running. A new lifecycle creates a fresh profile; regression fixtures prove restart persistence.
