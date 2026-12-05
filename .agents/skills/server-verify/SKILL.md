---
name: server-verify
description: Prepare a disposable, sandboxed Porcelain server, publish its connections and fixtures, drive HTTP/WebSocket with your own tools, retain evidence and stop owned processes. Use before calling a server change done, or to see what a route answers today.
---

# Server verification

From the checkout root, run `.agents/skills/server-verify/scripts/cli` for command help. It prepares deterministic fixtures; drive the server through HTTP and WebSocket.

## Prepare

```sh
C=.agents/skills/server-verify/scripts/cli
$C doctor
$C start
```

The instance scans the inventory every 250 ms so tests settle quickly. To measure background work as an installed server does it (CPU, Git processes), start it with `PORCELAIN_DEV_TIMING=production $C start`, which keeps the production scan interval and inventory staleness.

`doctor` separates startup dependencies (Node, Git, ps, the OS sandbox and installed checkout dependencies) from optional drivers. It works before an instance exists. `doctor --instance <id>` also checks ownership, build freshness, and a JSON health response.

`start` prints a short connection card: instance id, server/web/WebSocket URLs, private `connection.json` path, exact pairing-link command, evidence folder and stop command. The server's web URL serves the kit's minimal SPA shell, not the built web client; use web-verify for UI behavior.

Read private `connection.json` for build identity/freshness, fixture IDs and paths, required Origins, owner socket, data directory, credential-file paths, scoped routes, RPC examples and lifecycle commands. Commit/dirty fields are null without Git metadata. Connection metadata is removed after successful stop; keep credentials out of shared evidence.

## Find the contract

Schemas and endpoints in `packages/contracts/src/<area>/` are the map. For example, `renameProjectRequestSchema` in `projects/inventory.ts` defines `PATCH /api/projects/:projectId`. Read the affected contract before constructing requests. Encode IDs in path segments and use `URLSearchParams` for query values.

## Drive HTTP: Node, then curl

Use the fixture credential and Origin from the private connection card. For example, check paired inventory without printing the credential:

```sh
node --input-type=module - "$CONNECTION" <<'JS'
import { readFileSync } from 'node:fs';
const card = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const { credential } = JSON.parse(readFileSync(card.credentialFiles.fixture, 'utf8'));
const response = await fetch(new URL('/api/inventory', card.serverUrl), {
  headers: { authorization: `Bearer ${credential}`, origin: card.requiredOrigin.http },
});
const type = response.headers.get('content-type');
if (response.status !== 200 || !type?.includes('application/json'))
  throw new Error(`Inventory returned ${response.status} ${type}`);
console.log(response.status, type);
JS
```

Set `CONNECTION` to the printed connection path. Construct feature requests from their contracts and read back the resulting state.

Fallback: curl with `--include`, the card's Origin and fixture bearer. Keep bearer values out of output/traces. Check status **and content type**: a 200 with HTML can be the SPA fallback rather than an API response. The contracts in `packages/contracts` say which network routes need a paired caller. Public routes need no bearer. Paired routes accept the fixture bearer; browser sessions use their paired cookie. Browser pairing uses the exact printed `pairing-link` command, which mints a fresh one-time link. Treat its code as a secret.

Owner routes (`/pairings`, `/access`) use `ownerSocketPath`, never the TCP server URL. Node's `http.request({ socketPath, path, method, headers })` or `curl --unix-socket "$OWNER_SOCKET" --include http://localhost/access` reaches them; they need no paired bearer. Do not assume a TCP 200 proves owner access.

## Drive live RPC

Use Node's built-in WebSocket with the card's `webSocketUrl`, headers `authorization: Bearer <fixture credential>` and `origin: card.requiredOrigin.webSocket`. Browser WebSockets cannot set bearer headers: first `POST /api/live/tickets` using the paired cookie, then connect to `/api/live?ticket=<ticket>` with the same Origin. Tickets are one-time and short-lived; mint immediately before connecting.

After open, send the two objects in `live.protocolExample.notices` and `live.protocolExample.follow`. The protocol is Effect RPC JSON, not a bare subscription:

- Notices: `{ "_tag": "Request", "id": "1", "tag": "notices", "payload": null, "headers": [] }`. The null payload is required.
- Follow: `{ "_tag": "Request", "id": "2", "tag": "follow", "payload": { "projects": ["<projectId>"], "worktrees": [{ "projectId": "<projectId>", "worktreeId": "<worktreeId>", "paths": ["README.md"] }] }, "headers": [] }`.
- Notices arrive in `{ "_tag": "Chunk", "requestId": "1", "values": [...] }`. Read each value and send `{ "_tag": "Ack", "requestId": "1" }` after **every** chunk, including ready/subscribed/heartbeat, or the stream stalls.
- Follow completes with `Exit`; check its success. Wait for `subscribed` before changing the fixture, then observe the relevant notice. Bound the wait and close the socket in `finally`.

Use Git and the filesystem directly in `fixtures.repositoryPath`.

## Deterministic fixtures

`ids` prints fixture IDs/paths. `server project`, `server reviewed-files`, `server devices`, and `server receipt <id>` read retained typed state. All accept `--instance <id>`. Publishing and MCP commands have been removed.

## Measure transfer size

`apps/server/spec/integration/transfer-budgets.integration.ts` caps the bytes of the changes list, the first History page and a ready walkthrough on a large seeded repository; run it, and raise a budget in the same change only when the payload grows on purpose. For a before-and-after on a change to those routes, start web-verify with `--coding-tool` on each commit and run `node scripts/transfer-benchmark.ts seed <connection.json>`, then `run <connection.json> --out <file>` on each, and `compare <before> <after>`.

## Evidence and cleanup

The CLI records numbered, redacted fixture operations plus server and supervisor logs. Save your own sanitized HTTP status/content-type/body readbacks and WebSocket frames in `evidenceDirectory`. Direct driver calls do not automatically produce CLI records. Follow the [shared evidence reference](../verify-core/evidence.md) for readbacks, timings and gaps.

`status` passively reports captured supervisor ownership, stale build metadata and connection path; it does not prove HTTP health. `logs` reads redacted server logs even after source edits. Keep one instance per surface while iterating. Fixture actions refuse a stale build; stop/start after server, contract or CLI edits. A map-only edit needs no restart.

Run changed tests by name plus the map's named test for the changed feature, then execute the exact stop command printed on the card. Confirm retained evidence is readable. Stop has no idle expiry and keeps evidence; a repeated `stop --instance <id>` confirms an already completed stop without signaling processes. Failed cleanup exits nonzero and retains private runtime metadata for recovery. Inspect its report before retrying.

With several instances, name one using `--instance <id>`. After stop, evidence also requires the explicit id. The skill's disposable loopback setup does not prove LAN or remote behavior; run those journeys when the changed feature needs them.

## Live GitHub reads

On a fresh instance, run `$C github-read <owner/repository> <pr-number> <account>... --instance <id>` with authenticated host accounts that can read that repository. It reads that project and PR number and records account, PR and project-list readbacks. A temporary Unix-socket bridge permits only these reads through the host's `gh`, since the sandbox has no network or machine credentials. Tokens remain in memory/per-call environments; cleanup removes the shim and socket. This proves live reads with that transport adaptation, not sandbox network access.
