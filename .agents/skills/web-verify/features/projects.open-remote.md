# projects.open-remote

In the desktop app with a remote computer added, the navigator's `Open project` button becomes a menu "Open project on" with `This computer` and each remote computer by name: a remote computer browses that computer's own folders, registers the repository on it alone and opens its worktree under `/remotes/…`; `This computer` still opens a project on this computer.

## How to get to it (user POV)

- Desktop shell only. Sidebar (phone width: `Toggle Sidebar` first, or `ControlOrMeta+b`) → `Open project` (plus button) → menu "Open project on" → `This computer` or the remote computer's name (disabled with a status badge while it is not online) → dialog "Open project" ("Browse for a repository on <name>.") → folder → `Open repository`.
- A remote computer is added in Settings → `Computers` (route `/settings/computers`) → textbox `Pairing link` → `Add`.
- Without remote computers, `Open project` is a plain button (`projects.open-folder`).

## Driving it with browser

Preconditions: [surface baseline](README.md).

Required instance mode: `--desktop`.

### Setup: a second computer

1. `$C remote start`
   Expect: "remote computer Remote journey computer, project remote-sample", its address and `remote repository <path>` (call it `$REMOTE_REPO`).
2. `LINK=$($C remote pairing-link | head -1)`, Navigate to `/settings/computers`, replace the contents of textbox named `Pairing link` with the expanded value `$LINK`, click button `Add`, then wait for 'Online'
   Expect: list "Computers" with listitem "Remote journey computer" holding "Online".
3. A repository on each computer's project home, one commit each:
   ```sh
   git init -q -b main "$REMOTE_REPO/../elsewhere"
   printf '# Elsewhere\n' > "$REMOTE_REPO/../elsewhere/README.md"
   git -C "$REMOTE_REPO/../elsewhere" add README.md
   git -C "$REMOTE_REPO/../elsewhere" -c user.name=Verify -c user.email=verify@example.invalid commit -q -m "Initial commit"
   git init -q -b main "$REPO/../here"
   printf '# Here\n' > "$REPO/../here/README.md"
   git -C "$REPO/../here" add README.md
   git -C "$REPO/../here" -c user.name=Verify -c user.email=verify@example.invalid commit -q -m "Initial commit"
   ```

`projects-open-remote.desktop.e2e.ts` opens a project on the remote computer and one on this computer from the Open project menu, and checks both servers, the addresses and the navigator. Not in the test:

1. The folder dialog lists the disk of the computer you chose: "elsewhere" only on the remote, "here" only on this computer.
2. Inspect HTTP traffic: `POST /api/projects` goes to the remote's address (`127.0.0.1:<remote port>`), none to this computer's.
3. Tab titles: "Walkthrough — elsewhere · Remote journey computer" on the remote, "Walkthrough — here" on this computer.

### Observable proof

Reload navigator: here belongs only to This computer, elsewhere only to Remote journey computer; registration POST went to the remote.

## Gotchas

- The picker lists child folders and keeps Open repository disabled when Git cannot inspect the current folder’s `.git` marker.
- Requires --desktop for views without native picker/bridge; remotes persist in this browser. Remote fixture names are Remote journey computer and remote-sample.
- Remote menuitem uses the computer name only while online.
