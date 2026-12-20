# Request examples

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
