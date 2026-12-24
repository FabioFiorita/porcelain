---
name: server-verify
description: Check HTTP and live RPC behavior against a disposable sandboxed Porcelain server and retain redacted evidence.
---

# Server verification

From the checkout root run

```sh
C=.agents/skills/server-verify/scripts/cli
$C doctor
$C start
```

Run `$C --help` for the commands. Use `PORCELAIN_DEV_TIMING=production $C start` for CPU and background Git measurements. The default scans inventory every 250 ms. For speed seen from the web app use web-verify `start --production`. For UI work use web-verify because the server fixture serves a minimal SPA shell.

Read the card and private `connection.json` for origins, fixture IDs and paths, credentials, socket, RPC examples and lifecycle commands. Use `--instance <id>` with several instances. Keep credentials and one-time pairing links private.

## Drive and read back

Read the affected schema in `packages/contracts/src/<area>/` first. Encode path segments and use `URLSearchParams`. Follow the [Node, curl and WebSocket examples](references/requests.md).

- HTTP requests use the card's HTTP Origin. Check status, content type and resulting state because a 200 can contain the SPA. Use the fixture bearer for paired calls or the paired cookie in browsers. Mint a fresh link with the printed `pairing-link` command.
- Owner routes `/access` and `/pairings` use only `ownerSocketPath` without a bearer.
- For live RPC use the WebSocket Origin and fixture bearer. Browsers exchange the cookie for a short-lived single-use ticket at `POST /api/live/tickets`. Send the card's notices and follow requests, acknowledge every chunk, check the follow Exit and wait for subscribed before mutation. Bound waits and close in `finally`.

Run Git and filesystem changes in `fixtures.repositoryPath`. Use `ids`, `server project`, `server reviewed-files`, `server devices` and `server receipt <id>` for typed readbacks.

## Special journeys

On a fresh instance run `$C github-read <owner/repository> <pr-number> <account>... --instance <id>` with authorized host accounts. The temporary socket bridge permits only project and PR reads through host `gh`. Report that transport limitation. Loopback leaves LAN and remote behavior unverified. Drive those connections when affected.

Run `apps/server/spec/integration/transfer-budgets.integration.ts` for changes list, first History page or ready Walkthrough payloads. Raise limits only for deliberate growth. Start web-verify with `--coding-tool --real-timing` at each commit. Run `node scripts/transfer-benchmark.ts seed <connection.json>`, then `run <connection.json> --out <file>` on each and `compare <before> <after>`.

## Evidence and cleanup

Follow [shared evidence](../verify-core/evidence.md). Save sanitized HTTP readbacks and live frames in `evidenceDirectory` yourself. The CLI records fixture operations and logs. Use `status` for ownership and freshness, `doctor --instance <id>` for HTTP health and `logs` for diagnostics. Restart after server, contract or CLI edits.

Run changed tests and the map's named test. Instances have no idle expiry. Run the printed stop command and confirm evidence with `--instance <id>`. Repeated `stop --instance <id>` is safe. Failed cleanup keeps private recovery state. Inspect the report before retrying.
