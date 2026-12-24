---
screen: /computers
selectors:
  - 'Manage connections'
  - 'Hide connections'
  - 'Add connection'
  - 'Add a connection'
  - 'Preferred'
  - 'Active'
  - 'Prefer'
  - 'Remove connection'
  - 'Add'
tests:
  - packages/client/src/features/access/rules/remotes.spec.ts
  - packages/client/src/features/access/store.spec.ts
  - packages/client/src/features/access/store/route-transport.spec.ts
  - packages/client/src/features/live/commands/live-updates.spec.ts
api:
  - GET /api/health
  - POST /api/pair
  - GET /api/environment
  - GET /api/session
  - GET /api/access
  - GET /api/remote-access
  - POST /api/pairings
  - POST /api/access/revoke
---

# access.connections

A computer can retain several independently paired addresses, choose a preferred route and fall back without losing the selected workspace.

## How to get to it (user POV)

Worktree drawer → Settings → Computers → Manage connections → Add connection. Phones and tablets use the same Computers screen.

## Driving it with agent-device

Preconditions: [surface baseline](README.md).

1. Start with a paired disposable LAN connection and record its device ID. Manage connections → Add connection; paste a fresh Tailscale link from the same server and Pair. Expect one computer/two routes; independent server reads show the original device plus a distinct new device.
2. Keep preferred HTTP healthy but reject/close its WebSocket. An independently changed open file must update through the alternate route without navigation/foreground. Separately fail a read with healthy probes: it retries once on an authorized fallback.
3. Make LAN unavailable and open the same project/review through Tailscale. Computers shows Tailscale Active, LAN Preferred. Restore LAN: after it answers two status checks in a row, 30 seconds apart while the app is open, LAN is Active and new requests use it. The live connection already open on Tailscale is never dropped for this; it moves to LAN the next time it connects. A genuine route failure or an explicit preference edit can also replace the route without losing selection.
4. Prefer Tailscale; cold-launch and confirm routes/preference survive. Open a review/file. Remove the active route: the remaining route loads that computer. Last-route removal is disabled; Forget computer remains available with draft protection.
5. Try another server's link: different-computer explanation, no saved-route change. Invalid, expired and unreachable links leave the form open with error and Cancel.
6. Revoke active LAN while Tailscale is unreachable. Restore Tailscale without foreground/navigation, independently change the open file, and confirm recovery. Only confirmed rejection of every route ends recovery; an unreachable alternative stays retryable.
7. With a healthy session, fail only the HTTP status probe and background/foreground. The socket and active route stay; an independent file edit still arrives. After a long suspension, a successful session round trip keeps active reads without reloading them; active reads and pending Git receipts refresh only after a reconnect. A silent socket that cannot answer the existing RPC Ping/Pong is replaced even without a foreground event; a connection that never sends ready is bounded.
8. Exercise a lost write acknowledgement with the named regression: no write replay on another route. Preference/removal must retain pending Git operations.

Automated coverage: `remotes.spec.ts`, `store.spec.ts`, `route-transport.spec.ts`, `live-updates.spec.ts`.

## Adding a way in the computer already offers

With Manage sharing on for this phone and a second way in turned on at the computer, Manage connections lists that address with Add. Add asks the computer for a one-time link to that address, pairs there with the same permissions, and saves it as another connection. Expect a new row for this phone in the computer's Paired devices. When the phone cannot reach the address, expect an explanation, no saved connection and no pending link left on the computer. Without Manage sharing the list is absent and Add connection works as before.

## Gotchas

- Remove connection also ends that connection's access on the computer; when the computer does not confirm, an alert says so.
- Route probes have a 2.5-second deadline. Cancelling a read must keep a healthy active route; failed HTTP/live routes advance before retrying, and an exhausted cycle may retry all.
- Real Tailscale needs an authorized disposable endpoint. A loopback proxy proves fallback mechanics only. Save route requests, device readbacks and cold-launch evidence.
