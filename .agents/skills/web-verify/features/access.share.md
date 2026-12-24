# access.share

On the computer that runs Porcelain, Settings → Computers → This computer → Pair a device creates a one-time pairing link and its QR code for the one way in the device will work through.

## How to get to it (user POV)

- Workspace → `Toggle Sidebar` (phone width) → `Settings` (navigator footer) → `Computers` → `Open This computer: <name>`.
- Keyboard: `Alt+Shift+S` on the workspace (focus outside a text field) opens Settings, then `Computers` → `Open This computer: <name>`.
- Route: `/settings/computers/this-computer` (host-authorized browser or desktop).
- Controls: textbox "Device name" + `Create pairing link` (or `Enter` in the field); `Copy link`; `Revoke <device>`; `Cancel the link for <device>`.

## Driving it with browser

Preconditions: [surface baseline](README.md).

It lists the paired devices with the way in each is bound to, marks this browser, shows the pending links, and revokes another device or cancels a pending link.

Required instance mode: `--desktop`.

### Setup

None on disk. The default server has two paired devices, both bound to "This computer" (loopback): "Development setup" (the server kit's own) and "Verification browser" (this browser).

`access-share.desktop.e2e.ts` creates a link for one way in and reads its address, lists and revokes devices, cancels a pending link, keeps an issued link's caption while the way in changes, and holds the form through a failed Devices read.

Not in the test:

- With multiple ways in enabled, Opens through shows the selected way in and its full address on a separate wrapping line. Open the chooser: every option discloses its full address. Check at 1440, 1080 and 414 px in light and dark, including keyboard selection and Escape returning focus to the trigger.
- Capture the QR alone at browser zoom 100% and device pixel ratio 1. Decode those original pixels and a 0.5 px blurred copy, comparing both results with the issued link in memory. Repeat with independently issued links. Retain only decoder results and screenshots with the QR and link masked. At 414 px, the QR, scan caption and expiry must fit without horizontal overflow.
- Changing Opens through updates the address below it.
- Revoking a device cancels every pending link, because the server does not record who made each one. `$C server pending-links` lists nothing afterwards.
- After a reload, the revoked device is still gone from the list and from `GET /api/access`.

## Gotchas

- Host permission gates administration in both shells. Never revoke this browser; it has no Revoke action. Run access.device-trust before revoking Development setup, or restart afterward.
- Local network remains enabled; multiple ways in add Opens through. Links work once for 15 minutes and show Works once, until <time>.
- The fixture's 192.168.1.20 address has no listener. Keep real pairing codes private.

## Remote management and new pairing defaults

A device granted **Can manage sharing** may open that computer’s Devices and Pair a device controls remotely. Update permission remains separate. New links created in this form default both permissions on; verify each switch’s current state, and switch it off to opt out. Existing devices and legacy links do not gain management automatically. Old Can edit ways in grants remain narrower. Withdraw management, then verify the next administration request is refused while ordinary read access remains. Revocation still removes only the named device.

Drive real configured LAN/remote transport separately from the loopback sandbox. A remote loopback connection is intentionally refused administration even with a grant. Do not count a fake address, Host rewrite or simulated tunnel as physical network or OS permission proof.

Devices refresh while observed, including pairing or permission changes made on another device. Temporary read failure keeps the draft and confirmed list, disables sharing writes, and recovers without reload. Authentication loss clears prior private data; permission denial removes controls. Leaving the last observed Computers view stops its reads.
