---
screen: /+not-found
selectors:
  - 'Worktrees'
  - 'Settings'
  - 'Select a worktree'
tests:
  - packages/client/src/features/projects/commands/selection.spec.ts
api:
  - GET /api/environment
  - GET /api/session
---

# app.deep-links

Pairing links open the pairing form. Unknown destinations, including removed published-review links, return to the one existing copy of the tabs on Walkthrough, never a second copy. A launch without a destination opens the section that was on screen when the app last left the foreground (see [shell](app.shell.md)), and Walkthrough when there is none; a link's own destination wins over that place.

## How to get to it (user POV)

Open the development scheme at `/worktrees` or an old `/open/reviews/<id>` link.

## Driving it with agent-device

Open both warm and cold links. The old destination returns to the tabs on Walkthrough without crashing. After a cold launch and after each unknown link, switch to Files and swipe right from the very left edge: the worktree drawer opens, and the screen never slides away to reveal another tab. Open Settings and return. Pairing links retain their own form and validation; follow [pairing link](access.pairing-link.md).

## Gotchas

Old review records and routes have no compatibility reader.

The root stack always keeps the tabs as its anchor, so a `<Redirect>` or `replace` into `/(tabs)` stacks a second copy that the iOS edge back swipe pops. Leave a route file with `router.dismissTo(tabHref(...))`.
