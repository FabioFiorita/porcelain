# access.remote-detail

Computers is a unified list.

## How to get to it (user POV)

- Settings → Computers → Open <name>; `/settings/computers/<environmentId>`.

## Driving it with browser

Preconditions: [surface baseline](README.md).

This computer comes first, followed by saved computers. A saved row has an explicit Open <name> action, status, version/update information when online, and no search or filter. `/settings/computers/<environmentId>` opens its detail with the computer name in the breadcrumb. Browser and desktop both accept this route. A missing saved computer explains how to return to Computers and pair again.

Open Settings → Computers, paste a remote pairing link and click Add. Open the named row. Overview shows live name/status and update state; its Details disclosure contains address, Computer ID, version and this device’s ID; Saved connections lists saved addresses read-only. While the computer is online, Ways in shows that computer's live local network, Tailscale and Cloudflare tunnel settings when its owner let this app's device edit ways in, with the way in this app is connected through locked and explained; otherwise it says this device cannot see or change ways in. When this app reaches the computer through that computer's own address (127.0.0.1 or localhost, as the sandbox's remote does), it says instead that ways in cannot be seen or changed over this connection, granted or not. Update progress stays consistent with the computer list. Offline detail keeps the saved identity, says it has not been verified online and explains Pair again. Forget on this app lives in the Danger zone and protects unsaved drafts.

Escape, the Computers breadcrumb and browser Back restore list scroll and the Open <name> button's focus. Immediate Escape works after click or keyboard activation; input Escape is ignored. Forget ends this app's access on every saved way in, removes the row and moves focus to Computers list, so the next Escape can leave Settings. Close (×) leaves Settings from the detail in one step. Direct detail URLs reload safely. An extra segment on any other section is not found.

The former per-computer sidebar shortcut buttons were removed. Use Settings → Computers → Open <name>. An unavailable workspace's Computer settings action still opens that exact computer without changing the selected review.

Under Overview → Details → Connection history, check recent attempts for this computer, including why a socket ended and whether it refreshed in place. With a remote review open, mute incoming live frames while leaving HTTP available, then restore them after the original socket closes. Also close a healthy replacement socket briefly and confirm the close code and another successful attempt. Check that an actual page reload appears as Document reload and retains the prior events. Export history downloads these events for this computer as JSON.

Automated coverage: `access-remote-detail.desktop.e2e.ts`.

## Gotchas

- Offline saved details may be out of date; reconnect before claiming their current state. Keep the draft guard when forgetting.

A sharing manager also sees Devices and Pair a device for this exact computer, and Icon and Rename beside its name in Overview, the same controls as [access.environment-name](access.environment-name.md); a saved name or icon updates the heading, breadcrumb, Settings outline, Computers row and sidebar at once. Without the permission Overview says: Renaming and changing the icon need sharing access on this computer. The sandbox remote at 127.0.0.1 never grants it to a browser on another page; to drive the manager path, turn on the remote's Cloudflare tunnel with a test hostname through its owner socket (`PATCH /remote-access`), issue a pairing grant with `canManageSharing: true` (`POST /pairings`), replace the link's `a=` address with `http://<hostname>:<remote port>`, and launch the browser session with `--args "--host-resolver-rules=MAP <hostname> 127.0.0.1"`. The heading/breadcrumb retain that computer’s identity; turning off its management permission removes those controls on the next read. Details disclosures must work by keyboard and touch and return focus to their trigger. Update action and version state stay consistent with the Computers list.
