---
screen: /computer
selectors:
  - 'This computer'
  - 'This computer is no longer paired.'
  - 'Paired devices'
  - 'Revoke'
  - 'Cancel link'
  - 'Pair a device'
  - 'Name and icon'
  - 'Ways in'
  - 'Local network'
  - 'Tailscale'
  - 'Cloudflare tunnel'
tests:
  - packages/client/src/features/access/commands/share.spec.ts
api:
  - GET /api/access
  - POST /api/access/revoke
  - GET /api/inventory
  - PUT /api/environment/name
  - PUT /api/environment/icon
  - GET /api/remote-access
  - PATCH /api/remote-access
---

# access.computer

A saved computer's page, pushed in the Settings stack from Computers → This computer. Its header names the computer; the page shows its address, Name and icon, Ways in, Paired devices and Pair a device. Name and icon lets a phone that can manage sharing on that computer save its name with `Save` (empty goes back to the host name) and pick Desktop, Laptop, Server or Cloud; the header updates at once. Without that permission it says: Renaming and changing the icon need sharing access on this computer. Ways in shows that computer's local network, Tailscale and Cloudflare tunnel when its owner let this phone edit ways in; the way in the phone is connected through is locked with an explanation, and without the permission it says this device cannot see or change ways in; over a connection to the computer's own address (127.0.0.1, localhost or the emulator's 10.0.2.2, as `adb reverse` and the Android emulator connect) it says ways in cannot be seen or changed over this connection. Paired devices lists every device and pending link when this phone can manage sharing. Revoke and Cancel link ask first; the phone's own rows say This device and have no Revoke. Creating links and changing a device's permissions stay in the browser and desktop app.

## How to get to it (user POV)

- Settings → Computers → This computer on a saved computer's row.

## Driving it with agent-device

Preconditions: [surface baseline](README.md).

1. Open Computers → This computer on a paired computer. Expect a pushed page titled with that computer's name, its address, section headings Ways in, Paired devices and Pair a device over outlined groups, and an instruction to create a link from a computer with sharing access. Pair a second disposable device and leave one link pending. Revoke that device, confirm, and expect both rows gone, its next request answered 401 and the link refused. Native Back (and the iOS edge swipe) returns to Computers; there is no Close button and no tab bar around it. With multiple computers open each one and verify its identity.
2. Forget the computer from another path while its page is in the stack, then return to it: the page says This computer is no longer paired.
3. On tablets verify landscape and portrait: the page pushes inside the Settings modal and stays bounded.

Automated coverage: `share.spec.ts`.

## Gotchas

- Grant or remove "<device> can edit ways in" from a host browser's Paired devices, then reopen the page to see the editor appear or disappear; the phone cannot grant it to itself.
- The page names the selected host, not the phone. The phone revokes devices and cancels links, but cannot create a link to share or change permissions.
- Over the emulator's 10.0.2.2 the server never grants sharing to the phone, so Name and icon shows its refusal; through `adb reverse` to localhost the phone counts as the computer itself and gets the editor.
