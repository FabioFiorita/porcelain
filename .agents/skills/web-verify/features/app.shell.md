# app.shell

A browser with no session asks the real server for its inventory, gets 401, is sent to `/pair`, and sees the instructions to pair it instead of the workspace.

## How to get to it (user POV)

- Open Porcelain (`/` or any workspace or settings address) in a browser that was never paired, or whose session ended.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Start in a fresh unpaired context without minting a pairing link. Do not apply the paired baseline.

`app-routing.e2e.ts` checks that an unpaired browser lands on `/pair` instead of the page it asked for, and `app-first-paint.e2e.ts` that a browser set to dark opens dark before the app loads. The page's own text is covered in [access.pairing](access.pairing.md).

Not in the tests:

- `/settings/general` also goes to `/pair`: every paired route is guarded.
- Each unpaired load gets a 401 from `GET /api/inventory`.
- Compare the header mark beside Porcelain with `/icon-512.png` at 1440 and 414 in light and dark themes. It is a monochrome rounded square with one vertical route, a left jog then a right jog, and three round nodes. Retain screenshots beside the app icon; the mark follows the foreground colour.

- While a dark page waits for the app's script, `html` has class `dark` and the `theme-color` meta is `#161618`. The first script in `index.html` does this, so it must stay before the styles.

## Gotchas

- Run `$C pairing-link` and navigate this same tab to the link to pair the browser afterwards through a fresh one-time link (`access.pairing`), so the same instance can go on to other features. Disconnecting a paired browser from Settings → Computers → This computer reaches the same page by another path (`access.disconnect`).
- `/pair` shows the not-paired page only when the browser has no session; a paired browser that opens it is sent to its workspace.
