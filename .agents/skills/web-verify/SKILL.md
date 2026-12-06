---
name: web-verify
description: Prepare a disposable Porcelain server and Vite+, drive the web app with an independent browser tool following tool-neutral feature maps, profile it before and after a change, and retain evidence. Use before calling a web change done, when checking a feature or web performance, or when correcting a map.
---

# Web verification

From the repository root, `C=.agents/skills/web-verify/scripts/cli`. Run `$C` for command help. The CLI prepares disposable server/Vite+ processes and fixtures; use a browser driver for interactions and assertions.

## Prepare and connect

1. Run `$C doctor`, then `$C start --browser-fixture` for a paired journey. Use `$C start` for an unpaired journey.
2. Read the card: instance ID, server/web/WebSocket URLs, private `connection.json`, pairing-link command, evidence directory and stop command. The connection file adds build identity, fixture IDs/paths, required origins, owner socket, credential-file paths, initial route, web mode and status/log/remote-start commands.
3. Open the card's `browser fixture` URL in a fresh agent-browser session. It pairs only with that disposable server and works once. Keep the URL private, including its fragment. For a new session, use the card's pairing-link command to mint a new URL. For an unpaired journey, open the web URL from plain startup.

A new tab can share credentials with an existing tab, so give each journey its own `--session web-<id>`; never drive the person's own browser profile.

A restarted instance reuses its worktree-derived web port while free. Open the new instance’s fixture URL to pair again.

`start --walkthrough-sample` prepares a feature branch with committed files and a ready synthetic Walkthrough. `pnpm dev:walkthrough` starts this same sample; plain `pnpm dev` uses it too.

`start --desktop` exposes desktop-mode views without Electron's native bridge. `start --coding-tool` enables the fixture's fake coding tool in the disposable server's explicit coding-tool directory. Without it, no coding CLI is available. Host provider credentials and configuration variables are removed from verification supervisors.

## Drive and record

Drive the app with [agent-browser](references/agent-browser.md), in a session named after the instance, using snapshots, interactions and screenshots. For a refused or held request, or a dropped or held live connection, launch the session with the [failure injection](references/failure-injection.md) script. Close the browser session after the journey.

Read [the index](features/README.md), then the selected map for its entry points, locator conventions and expected states. `$C features` prints every web route with the features on it and each feature's optional desktop shell, tests and API endpoints, read from `apps/web/features.ts`. That file is keyed by the router's own route types, so web typecheck fails when a route is added or renamed without its features. Phone-width journeys use 414 × 896. Run shell/Git setup in `connection.json`'s `fixtures.repositoryPath`; use the fixture CLI for publications, typed readbacks and pairing:

```sh
$C server project --instance <id>
$C remote start --instance <id>
$C remote pairing-link --instance <id>
```

Development builds expose UI SDK's agent bridge as `window.porcelainAgent`, created before the app renders. Production builds leave it out. `snapshot()` lists the page's components with refs, labels, values and allowed actions; `query({ text, within, kind })` finds components and list items; `act({ steps: [{ ref, action, args }] })` runs component actions, such as setting a select or tabs value or pressing a dialog button, and reports what changed. Use it from agent-browser's `eval` to read state or reach a control quickly. A journey still drives what a person does through the page and asserts what the page shows.

Follow the [shared evidence reference](../verify-core/evidence.md). Measure web timings with `profile` (below) and retain relevant console and HTTP diagnostics.

## Sweep the standard states

Choose evidence for the behavior changed: drive the affected entry and return path, capture its result, and add widths, themes, long text or many items when those dimensions can change that behavior. Use the full sweep for shared shell, responsive layout or theme changes and broad visual audits; record why the selected states are sufficient. QA reuses the same evidence scope:

```sh
$C sweep "/$projectId/$worktreeId?entry=review" /settings/general --instance <id>
```

- Pass routes as paths (`/settings/general`) or feature maps. For `reviews.walkthrough-page`, use the explicit worktree route with `entry=review` above. Its map names the landing page `/`, which redirects. A map's `$projectId`, `$worktreeId` and `$environmentId` come from the instance; pass a concrete path for anything else. Pass the route the app settles on: a capture that lands elsewhere is a problem. Start with `--desktop` for `shell: desktop` maps such as Settings.
- `--board <png>` after a route compares it with that board: its first 1440 light capture (as-is, or the first seeded state when as-is has no review) beside the board, and the dark capture beside a `-D` or `-dark` sibling when one exists.
- Each route is captured at 1440, 1080 and 414, light and dark, in three states: as-is, then after a long-text fixture (maximum-length titles, prose, file names, computer, project and device names), then after a many-items fixture (changed files and devices). The seeds stack: many-items diffs against the fixture base, so Changes also lists the sample's and long-text's files. The seeds apply once per instance and stay: committed fixture work, devices, and the computer and project names. Each sweep also pairs one more `Sweep browser` device.
- As-is and a board beside it need a freshly started instance. On an instance an earlier sweep seeded, the first state is labelled `as-left` (the last seeded fixture, not the fixture) in the folders, the index and the JSON.
- Each capture loads the route in a fresh browser, waits for the network and text to settle, runs the checks at the listed size, then grows the window until scrolling panels show their whole content (up to 12,000 px tall) for the image. A capture whose browser call fails with a Chromium crash or out-of-memory error is retried once; a page or console error never is. The index's Retries section and the shot's `retried` field record `retried once after: <error>`, and the first attempt's problems stay, prefixed `attempt 1:`.
- Output goes to a numbered `NNN-sweep/` folder in the evidence directory: `index.md` (problems first, then a table per route), the PNGs, and `board-*.png` side-by-side images; `NNN-sweep.json` records the same results. Put the index in the PR body and attach the images.
- The sweep exits 1 when any capture has a page error, a console error, a failed document response, a redirect, horizontal page overflow, text running past its own box, a scrolling area wider than itself (one-row scrollers such as tab strips are exempt), a theme that did not apply, an unavailable or not-found page (including HTTP 200), or a board without a capture to compare, and when the sweep itself stops early. It still writes the index with everything captured so far, and stderr names the problem count, the first problem and the index.

## Compare approved boards

Run `$C board-diff --board sidebar --route /<project>/<worktree> --instance <id>` against a running instance. Set `PORCELAIN_BOARD_DIRECTORY` or pass `--board-directory <folder>` for the standalone HTML boards. Defaults: `--width 1440,414 --theme light,dark`.

The [board role maps](scripts/board-maps.json), described in [board comparison](features/app.board-comparison.md), cover sidebar, Changes, Settings, commit/History/graph, and PR screens. Each role names explicit selectors on both sides; text may differ. Extend the map when adding a screen. The command measures font size, line height, weight, letter spacing, resolved hex colour, four-sided padding/radius, row/column gap, height and visible icon presence. Length tolerance is 0.5 px; colour tolerance is one channel step; weight and icons are exact. Missing, ambiguous or hidden roles fail, as do unavailable pages, redirects and browser errors. Dedicated dark boards are used when available; otherwise their layout receives the approved desktop dark palette. This compares the mapped roles; icon identity and unmapped elements still need visual review.

Each run retains `index.md`, JSON and board/app screenshots in a numbered `board-diff` evidence folder, including on failure, and prints the Markdown table. Exit 0 means every mapped property matched; exit 1 names mismatches or capture problems. The map documents routes and setup for each screen. Browsers close on success and failure.

Use `board-diff` when the change alters an approved visual design. Include its element table in the PR body and fix mismatches introduced by the change. Record pre-existing or unrelated differences separately; they do not expand the requested work.

## Measure performance

Use `$C profile` before and after a change that should make the web faster, or that could make it slower:

```sh
$C profile --route "/$projectId/$worktreeId" --cpu 4 --instance <id>
$C profile --route "/$projectId/$worktreeId" --journey /tmp/open-file.txt --cpu 4 --instance <id>
$C profile-compare <before NNN-profile.json> <after NNN-profile.json>
```

- Without `--journey` it times loading the route. A journey is a text file outside the repository, so both commits run the same bytes, with one agent-browser command per line that performs the action and waits for its visible outcome:

  ```text
  find role treeitem click --name README.md
  wait --fn "[...document.querySelectorAll('h1')].some((heading) => heading.textContent === 'Sample repository')"
  ```

  Each run launches a fresh agent-browser session with the paired state, attaches Chrome DevTools, opens the route and waits for the DOM and its data requests to go quiet, then times the steps until the page stops changing again. A failing step saves `journey-failed.png`.

- Each of the runs (default 10) records settle time, long tasks, blocking time, script, layout and style time, layout and style counts, JS heap after GC and DOM nodes. One more evidence run, excluded from the numbers, saves a `.cpuprofile`, its hottest functions with source lines, and the final screen; `--heap` adds a heap snapshot and `--video` a recording. `--cpu 4` and `--network slow-4g` slow the browser the way a laptop on battery or a weak connection would.
- For "before", start an instance from a worktree on the base commit and run the identical command there. `profile-compare` refuses records whose route, journey, CPU, network, size or web mode differ, and marks a metric better or worse only when a two-sided Mann-Whitney test gives p < 0.05. Put its table, the hottest functions and the commits in the PR body.
- These are Vite development numbers: compare a profile only with another profile.

## Inject browser failures

For maps requiring injected failures, follow [failure injection](references/failure-injection.md).

## Restart and stop

Keep one instance per surface while iterating: Vite reloads web/shared-client edits. Server, contract or CLI edits make fixture operations refuse a stale build; stop and start again. A map-only edit needs no restart. When addressing several surface instances, pass `--instance <id>` on every command.

Run changed tests by name plus the selected map's named test for the changed feature. Then run the card's stop command and `$C evidence --instance <id>`. A confirmed stop removes private runtime/connection files and retains evidence. A failed stop exits nonzero and retains ownership state; inspect its report before retrying. Report live-driven maps separately from source review and automated specs.
