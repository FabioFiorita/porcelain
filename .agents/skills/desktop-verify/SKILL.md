---
name: desktop-verify
description: Verify disposable Porcelain Dev in real Electron on Linux or macOS through renderer CDP and the Electron main-process inspector. Use macOS for Keychain, Mac menus/sheets, Dock and Mac window transitions.
---

# Desktop verification

Drive only the disposable Porcelain Dev instance started here. Linux covers shared renderer, bridge, project registration, navigation and shutdown. Use macOS for Keychain, Mac menus and sheets, Dock and window transitions.

## Start

Read [the index](features/README.md) and feature map. Linux needs Electron and a display. If needed run `xvfb-run -a sh` and keep that shell open through stop. Run scripts entirely inside one Xvfb invocation.

```sh
C=.agents/skills/desktop-verify/scripts/cli
$C doctor
$C start
```

Run `$C --help` for the commands. Use the normal project install for missing Electron. Keep `connection.json` and the launch options private, including inherited environment values. The isolated home excludes host provider credentials. Only fixture executables in an explicit absolute `codingToolDirectory` are available.

The sample repository starts unregistered. Open it with the picker, then read project and worktree IDs from `/api/inventory` through the renderer. For a ready Walkthrough without native proof use web verification with `start --desktop --walkthrough-sample`.

## Drive the app

Attach to the published renderer CDP endpoint with `pnpm --dir .agents/skills exec agent-browser --session desktop-<instance> connect <card.rendererCdpEndpoint>`. Use `tab` to select the exact `card.rendererUrl`, follow the [web reference](../web-verify/references/agent-browser.md), then `close` to detach. The renderer uses `porcelain://app` and the trusted bridge. Never pair or navigate it as an HTTP browser. Separate HTTP and WebSocket clients must [pair with the disposable server](../server-verify/SKILL.md) using the card's origins.

For menus, BrowserWindow and IPC use [startDesktop and the main-process inspector](references/main-process.md). Always await `stop()` in `finally`. A new launch gets a fresh profile. Use regression fixtures for restart persistence.

Use Computer Use on the exact development window for a real Mac folder sheet. Accessibility needs a bus and window manager in the same owned session. Report substituted picker answers and emitted power events as bridge proof only. Name any unobserved dialogs or physical sleep/wake gaps. Keychain writes need a logged-in session, full screen an unlocked display. Never enable plaintext storage to prove encrypted persistence.

## Stop and verify

Follow the [shared evidence reference](../verify-core/evidence.md). Restart after source changes. Map edits need no restart.

```sh
$C status --instance <id>
$C logs --instance <id>
$C stop --instance <id>
$C evidence --instance <id>
```

Stop removes owned runtime data and keeps logs and evidence. Inspect incomplete shutdown before retrying. Registered instances have no idle expiry and stop on quit.

Run changed tests and the map's named test. Report tests separately from live journeys. On Linux use `xvfb-run -a pnpm --filter @porcelain/desktop test:e2e <file> --project portable`. Mac defaults to both portable and macos projects. Run affected `@macos` tests on a Mac because CI runs them only at promotion. Unit specs cover packaged launch refusal and build settings. Verify signing and fuses at release.
