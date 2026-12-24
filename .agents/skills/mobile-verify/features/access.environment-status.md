---
screen: /computers
selectors:
  - 'Online'
  - 'Offline'
  - 'Needs pairing'
  - 'Another server'
  - 'Update needed'
  - 'Checking'
  - 'Reconnecting'
  - 'reading-connection'
  - 'Pair again'
  - 'Open App Store'
  - 'Open Google Play'
tests:
  - packages/client/src/features/access/queries/environments.spec.ts
  - packages/client/spec/integration/environment-status.integration.ts
api:
  - GET /api/environment
  - GET /api/session
---

# access.environment-status

Each saved computer reports its connection state and refreshes when Computers gains focus or the app returns to the foreground.

The screen being read reports the same state for its computer. Every reading screen (the worktree tabs, Changed file, All changes, a step, a commit and its diff, a file and its timeline) and the file and screenshot sheets float one `reading-connection` notice at the top of their content; only the focused screen or sheet shows it, so a screen under Settings or a sheet stays quiet. After two seconds without an answer it reads Reconnecting. When the computer refuses this device it reads Needs pairing with one Pair again button, which opens the pairing sheet over Settings for that computer only, including after scanning a QR code; a link for another computer is refused. Re-pairing returns to the same page and position. It reads Another server answers when that applies, and Computer needs an update when the computer runs the older Porcelain. When this app is the older one it reads Update needed with one button: the app looks for an update by itself, then offers Restart to update, or the store when nothing arrived over the air. That button is also on the computer's row in Settings → Computers. A live notice this version cannot read also reads Update needed, and the app stops reconnecting until it is updated. The notice takes no layout space: the page, its content and its scroll position stay where they were while the computer is away and when it returns, and the notice leaves as soon as the computer answers. While any notice shows, the page's writes are disabled and the notice is their only explanation: Git Fetch and Pull, Mark reviewed, Ask and Try again in a Walkthrough conversation, Write, Update and Try again on the Walkthrough, and the Files create, rename, trash, pin and hide actions with the file sheet's Create or Rename. Copy, Open and Timeline stay available. The Worktrees list shows the same notice for the selected computer on a phone, or when no worktree is open beside it, and its worktree actions (delete, switch branch) and project rename and remove are disabled while that computer is away. Every write command also refuses at the moment it runs while the computer is away, so an alert or sheet opened earlier cannot write.

## How to get to it (user POV)

- Worktree drawer → Settings → Computers, or the deep link `porcelain.dev://computers`, with computers paired

## Driving it with agent-device

Preconditions: [surface baseline](README.md).

1. Open Computers. While a computer is live on its preferred address, its name and version are read once per connection and when the screen or app comes forward, not every 30 seconds. The card's computer shows Online, its current name/version and saved address. A pending read shows Checking; retries may show Reconnecting.
2. Suspend only the captured HTTP listener PID, verify HTTP is unresponsive, and expect Offline or Reconnecting within 45 seconds without reload. Resume that PID in `finally`; JSON health returns 200 and Online returns within 45 seconds.
3. Background/foreground: diagnostic HTTP probes stop in the background and resume without new pairing. After ten seconds or more away, the first thing the app does is ask the existing session to answer; one that stays silent for two and a half seconds is replaced, and the address is chosen again, so a phone that changed network while asleep is live again within about four seconds. A healthy live session stays Online when only its independent HTTP probe fails. Foreground checks the existing session before replacement and keeps active reads while it stays healthy; active reads and pending operations refresh only after a reconnect. Re-entering Settings also refreshes metadata.
4. On All changes and on a worktree tab, suspend the listener as in step 2. Within a few seconds `reading-connection` reads Reconnecting (in the raw snapshot; it is not interactive), the content keeps its place, and it leaves within seconds of resuming without moving the page. While it shows, History's Fetch and Pull and Changed file's Mark reviewed are disabled; they work again after resuming.
5. Revoke only the fixture's native device through the owner socket (`POST /access/revoke`); foreground/re-enter Computers. Expect Needs pairing and instructions to run porcelain pair. On a reading screen the notice reads Needs pairing; Pair again → Use development server → Pair → Close Settings returns to the same page without the notice.
6. With dedicated identity/protocol fixtures, route the saved address to a different installation or incompatible protocol. Expect Another server or Update needed respectively (a newer protocol also shows the store button in a development client); restore the original host and confirm recovery. Cold-launch the outdated app on Changes: the page itself shows Update needed with its button instead of a failed read.

Automated coverage: `environments.spec.ts`, `environment-status.integration.ts`.

## Gotchas

- An outage does not prove identity/protocol refusal. Online requires both identity/protocol and an authorized session; confirmed rejection of every saved route means Needs pairing; an unreachable alternate remains retryable. Live connection state is authoritative while a session is owned.
- Keep listener ownership and resume in `finally`; suspending only the launcher does not stop HTTP.
