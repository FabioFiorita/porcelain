---
name: web-verify
description: Drive disposable Porcelain web journeys, measure performance and correct feature maps.
---

# Web verification

From the checkout root set `C=.agents/skills/web-verify/scripts/cli`. Run `$C --help` for the commands.

## Connect

1. Run `$C doctor`, then `$C start --browser-fixture` for a paired journey or `$C start` for an unpaired one. Read the card and private `connection.json` for URLs, origins, fixture IDs, evidence and lifecycle commands.
2. Open the one-time browser fixture URL (unpaired uses the plain web URL) in a fresh [agent-browser](references/agent-browser.md) session `--session web-<id>`. Tabs can share credentials. Never use a personal profile or expose a pairing link or fragment. Mint a new link for each session and pair again after restart, even on the same port.
3. Read [the index](features/README.md) and selected map. `$C features` lists routes, shells, tests and endpoints from `apps/web/features.ts`. Drive the entry and return paths and assert visible results.

## Inject browser failures

For held or failed requests and live connections, launch with [failure injection](references/failure-injection.md).

Use `start --walkthrough-sample` for the ready synthetic Walkthrough used by `pnpm dev:walkthrough` and `pnpm dev`. Use `start --desktop` for desktop views without Electron's bridge. Only `start --coding-tool` enables the fake CLI. Host credentials stay isolated.

For the owner to try a change from another computer, run `pnpm dev --tailscale`. It serves the sample on this computer's Tailscale address, where Pair this browser answers this computer and devices signed in to the same Tailscale account, and refuses every other one. Only pairing is restricted: anyone who reaches that address can read this checkout's source through Vite.

Run Git in `fixtures.repositoryPath`. For typed readbacks and remote pairing use

```sh
$C server project --instance <id>
$C remote start --instance <id>
$C remote pairing-link --instance <id>
```

## Capture the result

Follow the [shared evidence reference](../verify-core/evidence.md). Keep console and HTTP diagnostics. Match before and after viewport, theme, fixture and scroll position. Wait for visible content before screenshots. Use 414 × 896 for phone journeys. Record why the chosen states cover the change.

For shared shell, responsive or theme changes and broad audits, start fresh and [sweep](references/captures.md) light and dark at 1440, 1080 and 414 with normal, long and crowded content. Seeding persists. Use settled paths or maps, desktop mode for Settings and the explicit review path below. Include the index and images in the PR, checking problems even on failure.

```sh
$C sweep "/$projectId/$worktreeId?entry=review" /settings/general --instance <id>
```

## Measure performance

When speed could change, [profile](references/profiling.md) both commits in separate worktrees with identical settings and the same journey file outside the repo. Include commits, comparison table and hottest functions. Measure an instance started with `--production`, or with `--real-timing` for readable function names, and compare only profiles from the same kind.

```sh
$C start --production
$C profile --route "/$projectId/$worktreeId" --cpu 4 --instance <id>
$C profile --route "/$projectId/$worktreeId" --journey "$journey" --cpu 4 --instance <id>
$C profile-compare <before NNN-profile.json> <after NNN-profile.json>
```

## Finish

Vite reloads web and shared-client edits. Restart after server, contract or CLI edits, and a `--production` instance after any edit. Use `--instance <id>` when running several instances. Run changed tests and the map's named test. Close the browser session, run the card's stop command, then `$C evidence --instance <id>`. A failed stop keeps private ownership state for recovery. Inspect its report before retrying. Distinguish live journeys, automated tests and source review.
