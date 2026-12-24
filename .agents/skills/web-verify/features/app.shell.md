# app.shell

A browser with no session asks the real server for its inventory, gets 401, is sent to `/pair`, and sees the instructions to pair it instead of the workspace.

## How to get to it (user POV)

- Open Porcelain (`/` or any workspace or settings address) in a browser that was never paired, or whose session ended.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Start in a fresh unpaired context without minting a pairing link. Do not apply the paired baseline.

1. Navigate to `/`
   Expect: URL `/pair`; heading "Porcelain" (level 1); heading "This browser is not paired"; the three-step list named "How pairing works"; code `porcelain pair "This browser" --address http://127.0.0.1:<port>` naming the web origin the CLI started; no region "Review content". `$C server devices` lists only the server's own "Development setup".
2. Navigate to `/settings/general`
   Expect: also redirected to `/pair` with the same heading: every paired route is guarded.
3. Inspect HTTP traffic
   Expect: `GET /api/inventory` answered 401 for each load.
4. Compare the header mark beside Porcelain with `/icon-512.png` at 1440 and 414 in light and dark themes. It is a monochrome rounded square with one vertical route, a left jog then a right jog, and three round nodes. Retain screenshots beside the app icon; the mark follows the foreground colour.

5. Pair, choose Dark in Settings on a light system, then hold the app's script and reload
   Expect: the page is dark while it waits, `html` has class `dark` and the `theme-color` meta is `#161618`. The first script in `index.html` does this, so it must stay before the styles.

Automated coverage: `app-routing.e2e.ts`, `app-first-paint.e2e.ts`.

## Gotchas

- Run `$C pairing-link` and navigate this same tab to the link to pair the browser afterwards through a fresh one-time link (`access.pairing`), so the same instance can go on to other features. Disconnecting a paired browser from Settings → Computers → This computer reaches the same page by another path (`access.disconnect`).
- `/pair` shows the not-paired page only when the browser has no session; a paired browser that opens it is sent to its workspace.
