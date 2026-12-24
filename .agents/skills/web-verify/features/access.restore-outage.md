# access.restore-outage

When a reload's session restore fails for a reason other than "not paired" (inventory answers an error, not 401), the page keeps the workspace address and shows the retrying workspace error instead of the not-paired page, and it opens the workspace by itself once the connection returns. A server that stops answering under an open page is announced after two seconds, and one that comes back updated offers a reload. A page whose start-up files cannot load says so instead of staying white.

## How to get to it (user POV)

- Reload (or open) a workspace address `/<projectId>/<worktreeId>`, or `/pair` without a link, while the server cannot answer.
- The error retries on the window's `online`, `focus` and `visibilitychange` events.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Opening `/pair` during the outage shows the same retrying error, not the not-paired page.

1. Navigate to `/`, click button `Side panel`, click tab `Files`
   Expect: tab "Files" selected; URL `/<projectId>/<worktreeId>?…surface=files` (call its path and query `$WORKSPACE`).
2. Answer matching `GET /api/inventory` requests with 503 in the browser (see [routing recipes and per-map instructions](../references/failure-injection.md)), then navigate to `$WORKSPACE` and wait for text 'Could not display the workspace.'
   Expect: alert with the one line "Could not display the workspace." and one button "Try again"; NO heading "This browser is not paired"; URL still `$WORKSPACE`. Inspect HTTP traffic lists `GET /api/inventory` answered 503 (not 401); Inspect console holds "ConnectionError: Could not reach Porcelain to restore this browser session.".
3. Restore HTTP pass-through (dispatch `online` only for access.restore-outage), then wait for region named `Review content`
   Expect: HTTP pass-through is restored and the page receives the `online` event; without another full page load, region "Review content" appears; URL still `$WORKSPACE`.
4. Click button `Side panel`
   Expect: tab "Files" [selected] (the `surface=files` search survived).

### The pairing page during the outage

5. Answer matching `GET /api/inventory` requests with 503 in the browser (see [routing recipes and per-map instructions](../references/failure-injection.md)), then navigate to `/pair` and wait for text 'Could not display the workspace.'
   Expect: the workspace error, not the heading "This browser is not paired".
6. Restore HTTP pass-through (dispatch `online` only for access.restore-outage), then wait for region named `Review content`
   Expect: region "Review content": the paired browser left `/pair` for its workspace.

### The server stops answering while the page is open

7. Run `porcelainOutage.dropLive()` on the open workspace
   Expect: after two seconds the notification "Reconnecting to Porcelain" with "This page may be out of date."; controls that write, such as `Mark README.md as reviewed`, are disabled and say "Porcelain is not answering". What was open stays readable.
8. Run `porcelainOutage.restore()`
   Expect: the notification leaves by itself and the controls work again.
9. Drop the live connection, make `GET /api/environment` answer a different `version`, then restore the live connection
   Expect: the notification "Porcelain was updated" with button "Reload". An unsaved file still asks before the page leaves.

### A start-up file fails to load

10. Abort the next request for the page's main script (`/assets/index-*.js` in a production build), then reload
    Expect: the alert "Porcelain could not load." with button "Try again" instead of a white page.
11. Remove the route, then click button `Try again`
    Expect: the workspace opens at the same URL.

### Observable proof

Record unchanged workspace URL through 503/recovery, zero `/pair` navigation, and expected console error “Could not reach Porcelain to restore this browser session.”

Automated coverage: `access-restore-outage.e2e.ts`, `local-connection.spec.ts`.

## Gotchas

- Restore pass-through and dispatch `online`; headless pages may receive no focus/visibility event. Reloading would prove a different path.
- “Could not reach Porcelain to restore this browser session.” is expected during outage.
- One 401 on a request does not sign the browser out: the page asks `GET /api/session` first and stays when that answers 200.
