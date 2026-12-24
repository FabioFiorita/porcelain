# access.pairing

Opening a one-time pairing link checks the server's health, redeems the code as a new device, opens the connected workspace, and leaves no code in the address bar.

## How to get to it (user POV)

- `porcelain pair "<label>"` prints the app link `https://porcelain.fabiofiorita.com/open/pair#c=<code>&e=<installation id>&a=<addresses>`; in a browser its page continues to `<first address>/pair#c=<code>&e=<installation id>` (a full page load), the link this map opens. When every address is on this computer (`localhost`, `127.0.0.1`, `[::1]`), it prints that `/pair` link itself, without a QR code.
- The not-paired page shows the `porcelain pair "This browser" --address <origin>` command to get one.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Start in a fresh unpaired context; mint the first link with `$C pairing-link`. Do not apply the paired baseline.

A browser with a valid session goes to its workspace when it opens `/pair` without a link or reopens an unusable link. An unusable link still cannot pair an unpaired browser.

The tests drive every state:

- `access-pair-open-page.e2e.ts`: a fresh link entered in the open not-paired page.
- `access-pairing.e2e.ts`: a paired browser opening `/pair`; a used link reopened by its own browser, by a clean one and by a revoked one; revoked and expired links; a fresh link that arrives while the session restore is still held.
- `access-pairing-states.e2e.ts`: the first-run page, each refused link with its reason and recovery, and "Checking the link with your computer" while `POST /api/pair` is held.

Not in the tests: a successful pairing sends `GET /api/health` 200, `POST /api/pair` 200, `GET /api/inventory` 200. Reopening a used link in its own browser gets its `POST /api/pair` refused, then reads the session and inventory successfully.

### Observable proof

Reload: workspace remains without `#c=`; `$C server devices` contains Verification browser.

## Gotchas

- Use a separate fresh context for replay refusal; clearing live cookies can race session renewal. A valid existing session may still open the workspace after refusing a used code.
- Inspect pairing requests before navigation clears network history. Sanitize pairing fragments from browser artifacts.
