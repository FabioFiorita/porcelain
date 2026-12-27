---
selectors:
  - window.json
  - porcelain:fullscreen
  - desktop-sidebar-header
  - desktop-fullscreen
tests:
  - apps/desktop/spec/e2e/window.e2e.ts
  - apps/desktop/src/rules/window-bounds.spec.ts
  - apps/desktop/src/rules/page-crash.spec.ts
api:
  - GET /api/live
---

# app.window

The desktop app's window and the private server behind it. Loopback trust boundaries and draining shutdown are portable; traffic lights, Dock reopening and Mac window transitions require macOS.

## How to get to it (user POV)

- resize, move, maximize or enter full screen with the traffic lights or View › Toggle Full Screen
- close the window with ⇧⌘W or the red button, reopen it from the Dock
- quit with ⌘Q
- right-click text, a link or an image in the window

## Driving it with Electron

Preconditions: [surface baseline](README.md).

On Linux, drive step 5 and quit through the lifecycle's `stop()` or the card's stop command: captured app/server PIDs exit normally, the owner socket disappears and the retained server log records shutdown. The named `portable` regressions also hold log writes and interrupt request setup to verify draining. Steps 1–3 and Mac window restoration use the `macos` project; Linux closing its last window quits the app rather than leaving it available in the Dock.

1. Inspect the sidebar: traffic lights have clearance, also after View → Zoom Out three times, the header drags, and buttons remain clickable. Resize, maximize and enter/leave full screen through the traffic lights and View → Toggle Full Screen; the sidebar inset follows full screen.
2. Choose an appearance. For restart persistence, use the named regression's reusable disposable profile: restore bounds, maximized state, appearance and project. Confirm the main worktree card in Projects and worktrees remains visible with aria-current=page after reopening or restarting. A fresh CLI start creates a new profile.
3. Close with ⇧⌘W. The captured server PID stays alive; passive `status --instance <id>` has no page targets. Activate the same development app from the Dock; its window returns.
4. Quit with ⌘Q or the card's stop command. Captured app/server PIDs exit, the owner socket disappears, and retained `server.log` includes shutdown. Inspect the stop outcome for a normal exit.
5. Through the paired HTTP boundary, verify the server is loopback-only and refuses unauthenticated/wrong credentials. The renderer must expose no credential, cookies or Node access.

To check Quit with a draft, edit a file and request Quit while its text is unsaved. The native question offers Keep editing and Quit without saving. Choose Keep editing, save the file, then quit and relaunch the same profile to read it back. Repeat with an outside edit that blocks saving. Keep editing must leave the draft and Copy draft available. After resolving the draft, Quit exits without a question.

With an unsaved draft, close the window. Choose Keep editing or press Escape and confirm the draft is still open. Choose Close without saving on a second close and verify the file on disk retains its saved content.

If the page's process stops, the window loads it again at the same address; edits that were not saved are gone, so Quit does not ask about them. The third stop within a minute asks to Reload or Quit. Call `webContents.forcefullyCrashRenderer()` through `electron.evaluate` to check it, and find `the page stopped` in `server.log`. If the server stops, or does not start in time, the app offers Restart Porcelain and Quit. Replace `dialog.showMessageBoxSync` and `app.relaunch` before stopping the captured server PID, so no second app starts.

A saved window that hangs over an edge, or lies across two displays, opens at the same size fully on the display that showed most of it. It opens at the default size only when no display shows any of it.

Right-click a misspelled word while editing: suggestions and Add to Dictionary come first. A web link offers Copy Link and an image Copy Image. The menu is native, so a page screenshot does not show it.

A `porcelain://open` link opens in the page that is already showing, like choosing the worktree in the sidebar: an unsaved draft is kept, and Back and then Resume edit show it again. A page that has not loaded yet, or has crashed, loads the link's address instead.

When a Walkthrough becomes ready on any connected computer and Porcelain is not in front, macOS shows "A Walkthrough is ready"; a click opens it. Several that finish before the developer returns share one notification that counts them, and a click opens the newest. Settings → General → Notifications turns it off; it starts on. macOS asks for permission the first time. Nothing shows while the window is closed, because the page is what hears from the computers. Check on a Mac with Porcelain Dev: the real banner, the permission question and the click.

Automated coverage: `window.e2e.ts`, `window-bounds.spec.ts`, `page-crash.spec.ts`, and `walkthroughs-ready-notice.desktop.e2e.ts` for the notification setting.

## Gotchas

- Full-screen transitions require an awake, unlocked macOS session. Wait for native events; renderer closure alone does not establish native window closure before Dock activation.
- Read `electron.process` (the app's child process) when checking its exit code. Quit must finish pending window persistence and log writes before exiting; shutdown fallback is a failure.
- The development Quit item is “Quit Porcelain Dev”. Use the same owned profile for restart proof.
