# access.disconnect

Settings → Computers → This computer → "Disconnect this browser" ends this browser's access and shows how to pair it again: the device leaves the server's paired list and its credential stops working. It is refused, with the file on disk left alone, while a file draft cannot be saved.

## How to get to it (user POV)

- Sidebar (phone width: `Toggle Sidebar` first) → `Settings` → `Computers` → `Open This computer: <name>` → `Disconnect this browser`.
- `Alt+Shift+S` opens Settings (ignored while focus is in a text field or the file editor); then the `Computers` → `Open This computer: <name>`.
- Route `/settings/computers/this-computer` opens the section directly (a full page load: it drops unsaved drafts, so do not use it for the refusal case).
- Disconnect this browser is nested in This computer in web mode. The desktop app omits that browser-only action.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

None before the journey. It writes README.md on disk in the middle, after the editor is open and before the draft is typed.

`access-disconnect.e2e.ts` drives both cases: the refusal while a draft cannot be saved, then Reload, the disconnect, the not-paired page and the device gone from the server.

Not in the test:

- The refusal keeps the URL at `/settings/computers/this-computer` and sends no `DELETE /api/session`. The one `POST /api/worktrees/<worktreeId>/files` answers 409.
- Closing Settings returns to the same open editor and draft, with no Resume edit.
- `DELETE /api/session` answers 204. Opening `/` afterwards goes to `/pair`, and `GET /api/session` answers 401. Read the traffic after each load.

### Observable proof

Keep the refused draft/disk text and 409 with zero session DELETEs. After disconnect, reload still shows `/pair`/401 and `$C server devices` no longer lists Verification browser.

## Gotchas

- Write the outside change after Edit opens and before entering the draft. In-app Settings navigation preserves the draft; full navigation discards it and invalidates the refusal proof. Alt+Shift+S is ignored in the editor, so use sidebar Settings.
- Below 720 px Edit/Resume edit are visually hidden but keep their accessible names.
- After disconnect mint/redeem a fresh link in the same tab. Pairing a browser that is still paired replaces its earlier device.
