# access.restore-outage

When a reload's session restore fails for a reason other than "not paired" (inventory answers an error, not 401), the page keeps the workspace address and shows the retrying workspace error instead of the not-paired page, and it opens the workspace by itself once the connection returns. A server that stops answering under an open page is announced after two seconds, and one that comes back updated offers a reload. A page whose start-up files cannot load says so instead of staying white.

## How to get to it (user POV)

- Reload (or open) a workspace address `/<projectId>/<worktreeId>`, or `/pair` without a link, while the server cannot answer.
- The error retries on the window's `online`, `focus` and `visibilitychange` events.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Opening `/pair` during the outage shows the same retrying error, not the not-paired page.

`access-restore-outage.e2e.ts` fails the session restore on a reload of the workspace and on `/pair`, then ends the outage and checks that the workspace returns at the same address with its Files tab. It also checks that one refused request does not sign the browser out. Not in the test: the outage alert has one button, "Try again". By hand, answer `GET /api/inventory` with 503 (see [routing recipes and per-map instructions](../references/failure-injection.md)); a 401 would mean "not paired".

### The server stops answering while the page is open

`local-connection.spec.ts` covers the two-second wait, when writes are held and when a reload is offered. The page itself is checked by hand:

1. Run `porcelainOutage.dropLive()` on the open workspace
   Expect: after two seconds the notification "Reconnecting to Porcelain" with "This page may be out of date."; controls that write, such as `Mark README.md as reviewed`, are disabled and say "Porcelain is not answering". What was open stays readable.
2. Run `porcelainOutage.restore()`
   Expect: the notification leaves by itself and the controls work again.
3. Drop the live connection, make `GET /api/environment` answer a different `version`, then restore the live connection
   Expect: the notification "Porcelain was updated" with button "Reload". An unsaved file still asks before the page leaves.

### A start-up file fails to load

1. Abort the next request for the page's main script (`/assets/index-*.js` in a production build), then reload
   Expect: the alert "Porcelain could not load." with button "Try again" instead of a white page.
2. Remove the route, then click button `Try again`
   Expect: the workspace opens at the same URL.

### Observable proof

Record unchanged workspace URL through 503/recovery, zero `/pair` navigation, and expected console error “Could not reach Porcelain to restore this browser session.”

## Gotchas

- Restore pass-through and dispatch `online`; headless pages may receive no focus/visibility event. Reloading would prove a different path.
- “Could not reach Porcelain to restore this browser session.” is expected during outage.
- One 401 on a request does not sign the browser out: the page asks `GET /api/session` first and stays when that answers 200.
