---
selectors:
  - 'Check for updates'
  - 'Up to date'
  - 'This build updates by reinstalling; there is no update feed yet.'
  - 'Could not check for an app update.'
tests:
  - apps/desktop/src/adapters/app-update.spec.ts
  - apps/web/src/features/access/rules/app-update.spec.ts
  - apps/web/spec/e2e/access-app-update.desktop.e2e.ts
  - apps/desktop/spec/e2e/menus.e2e.ts
api: []
---

# app.update

The release Mac app checks its own update feed from Settings and installs an offered release.

## How to get to it (user POV)

- Sidebar › Settings › Computers › Check for updates beside Update all. This computer shows the app version and update state.
- An open app checks again every six hours and a minute after the machine wakes. A new release shows the same badge; a failed background check shows nothing.
- Porcelain › Settings… or ⌘, opens the same Settings dialog over the workspace; while it is open, the menu leaves it as it is.
- The sidebar footer Update badge appears when an update exists and opens an upward Updates available popover with the Mac app and eligible computers. Manage computers opens Settings → Computers.
- Escape returns from computer details to Computers, then to the workspace; Close (×) returns to the workspace in one step. There is no separate update shortcut.

## Driving it with Electron

Preconditions: [surface baseline](README.md).

1. In Porcelain Dev use native `open-settings` → Computers → Open This computer: <name>. Expect the app version and reinstall message, with no Check for updates control. Escape returns to Computers, then Close or Escape to the workspace.
2. For enabled controls use `access-app-update.desktop.e2e.ts`'s typed updater-port fixture: hold Check for updates, then answer with idle, error or available, and separately reject the check. Expect checking/disabled, Up to date, release plus Restart to update, or error. Recheck after an error to recover. In the open Update popover, publish an app-feed error and click Try again: the app-check counter must increase, stale install actions stay absent while checking, and the completed check restores either the offer or No updates available. Opening Update or entering Computers must not start another app-feed check. The spec covers the background check; its timing needs a build with a feed.
3. Offer a release while the check is pending: Install remains disabled until it finishes. Install once; during download Install disappears and Check for updates is disabled. Reload and submit twice; observe one download/restart. A failed check clears the offer; a failed download cannot be installed.
4. For a signed candidate in release verification, confirm `app-update.yml`, feed capability and Check for updates. Observe a check before download/signature/restart proof.
5. In the updater-port fixture, publish an error with a long unbroken request identifier, then a long prose diagnostic. At 1440 and 414 in light and dark, the whole popover stays inside the viewport, the entire diagnostic remains readable by scrolling, and Try again and Manage computers remain reachable. Escape after failure returns focus to Settings; Enter opens Settings and closes a phone-width sidebar. Reject a check after an available release: Restart to update must disappear until a successful check restores an offer.

Automated coverage: `app-update.spec.ts`, `app-update.spec.ts`, `access-app-update.desktop.e2e.ts`, `menus.e2e.ts`.

## Gotchas

- The disposable app has no release feed. Never enable one or use the installed app for this journey; fixture proof does not establish signed download/restart.
- Updates belong to the Mac app even while viewing a LAN/remote server; they must not POST a server update. Desktop mode alone does not grant the release capability.
