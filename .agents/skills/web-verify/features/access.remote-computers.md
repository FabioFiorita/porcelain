# access.remote-computers

Settings → Computers lists This computer first, then saved computers. The list has no search. Each row shows name and status, current/latest version and an eligible update offer. Add computer keeps the paste-link flow: run porcelain pair on the other computer, paste the full link and click Add.

## How to get to it (user POV)

- Settings → Computers → Add computer; saved computer → Open <name> or Forget.

## Driving it with browser

Preconditions: [surface baseline](README.md).

In a disposable desktop instance open Computers. There is one listitem, This computer. Add a malformed link and expect its validation message. A link for this same computer is refused. Add a real remote link; the named row appears online. Open <name> shows detail at `/settings/computers/<environmentId>`.

Return to the list and retry the consumed link: it is refused. Revoke the remote credential at its host and reload; detail now says Needs pairing. Forget on this app removes the saved row, leaving only This computer. Forget also ends this app's access on the host; when the host does not confirm, a notice says this device may still have access.

Automated coverage: `access-remote-computers.desktop.e2e.ts`.

## Gotchas

- Consumed/same-computer links must not add a saved connection. Use fresh links and independent device readbacks.

### Connection lifecycle

With a paired, live remote, fail only its HTTP status request in the browser and return focus. Independently read host health, then change an open remote file on disk: the existing socket remains open, Online stays visible and the file updates. Repeated ordinary focus changes must retain the socket. A preferred address that answers two status checks in a row takes new requests back from the fallback, and the socket follows the next time it connects. Returning focus after any absence, however long, checks that session with one round trip and keeps every open read: a healthy session sends no other requests. Active reads and pending Git receipts refresh only after a real reconnect.

Hold the first foreground `follow` reply past its deadline while forwarding the other RPC frames, including pongs. The same socket attempts one more `follow` with the current subscription. Release the held reply after the fresh `follow` succeeds, then confirm Online and an independent file change without a new live ticket or socket. Separately, drop every inbound frame before foreground and confirm that the silent session is replaced within the original deadline before receiving fresh file data.

Drop the actual live socket, restore transport and verify a replacement session receives the current subscription and fresh file data without a reload. A silent socket and an initial ready handshake that never arrives must also recover within their bounded setup/probe deadlines. Confirmed revocation ends retries; an unreachable alternative does not count as revoked. Forget stops that computer's session while other computers remain available. Retain socket open/close counts, frames, route identity, status-probe failures and independent file readbacks.

### Isolation and silent transport

With a healthy local workspace and a paired remote, interrupt only the remote HTTP/WebSocket transport. The healthy workspace remains usable, retains its draft and selection, and still receives independent file changes. Restoring the remote recovers its selected workspace without re-pairing. Record the fixture scale and per-host requests/socket counts. Repeat foreground with a healthy fallback and fail only diagnostic HTTP reads: neither hint replaces its session. Effect RPC's existing Ping/Pong detects a silent peer without a focus event; prove that separately from an explicit close. Browser injection and loopback do not establish native sleep or physical LAN/Tailscale behavior.

### Computer updates

Check for updates sits beside Update all in the Computers header and refreshes all applicable computer statuses with `GET /api/service/update?refresh=true`, which makes each computer ask npm again; entering Computers sends no `refresh` and may repeat an answer up to ten minutes old. Current versions have no Mac app/Porcelain prefix; normal no-update status says Up to date, and a failed npm lookup (`latest: null`) says Could not get the latest version from npm. Progress, errors, permission refusal and offline/unavailable states retain their distinct meanings. The Mac app still installs through its bridge, never the service update endpoint.
