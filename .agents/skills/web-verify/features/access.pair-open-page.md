# access.pair-open-page

A one-time link entered in a tab that already shows the not-paired page (`/pair`) pairs the browser without a reload of its own and opens the workspace, leaving no code in the address.

## How to get to it (user POV)

- The not-paired page is open at `/pair` → paste or follow the one-time link (`/pair#c=<code>&e=<installation id>`) in the same tab. Only the fragment changes, so the page's `hashchange` listener re-runs the pairing loader.
- The link comes from `porcelain pair` on the host, or from Settings → Computers → This computer → Pair a device → "Create pairing link" in the desktop app.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Start unpaired at `/pair`, then mint a fresh link with `$C pairing-link` and open it in that same tab. Do not apply the paired baseline.

`access-pair-open-page.e2e.ts` follows the link in the open `/pair` tab and checks the workspace, the cleared fragment and the new device.

Not in the test: the traffic is `GET /api/health` 200, `POST /api/pair` 200, `GET /api/inventory` 200.

### Observable proof

Reload `/`: workspace remains, no pairing fragment. `$C server devices` contains Verification browser.

## Gotchas

- Start at `/pair` unpaired for same-tab entry; another starting route performs a full load. A paired browser opening `/pair` redirects to its workspace.
- Settings → Computers → This computer → Pair a device → Create pairing link is another source for the same one-time link.
- The page gives the reason when the server still knows this browser: its access was revoked, it went 90 days unused, or it was paired for another way in. Revoke it with the page open and wait for the reason; no reload is needed.
