# access.environment-name

Settings names the computer Porcelain runs on and picks its icon (desktop, laptop, server or cloud; desktop until one is picked). Project controls keep that identity accessible; captions show the icon and name when multiple computers are connected, and only the icon, with the name in a tooltip, when the project or computer name would be cut off. The application header stays Porcelain.

## How to get to it (user POV)

- Workspace → `Toggle Sidebar` (phone width) → the application header shows "Porcelain" and project controls name their computer; captions appear only with multiple connected computers.
- Navigator footer `Settings` (or `Alt+Shift+S` on the workspace, focus outside a text field) → `Computers` → `Open This computer: <name>` → `Rename` beside the title → textbox "Name of this computer" → `Save` (or `Enter` in the field); `Cancel` or `Escape` closes the field.
- Same page → `Icon: <icon>` beside `Rename` → menu "Icon of this computer" → `Desktop`, `Laptop`, `Server` or `Cloud`; the choice saves at once. `Desktop` is the default and clears the choice.
- Route: `/settings/computers/this-computer` (host-authorized browser or desktop).
- The sidebar caption needs a second computer: `$C remote start`, then add `$C remote pairing-link` in Settings → `Computers` → `Pairing link` → `Add` (see [projects.remote-workspace](projects.remote-workspace.md)). The remote computer's icon comes from its own inventory: set it with `PUT /api/environment/icon` on the remote server.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Computer details, pairing and project identity use the host name until the owner saves a name in Settings → Computers → This computer. The title, tab title and accessible project identity then show that name, and saving an empty name goes back to the host name. The application header and footer keep their own labels.

Required instance mode: `--desktop`.

### Setup

`HOST=$(hostname)`: the server reads the machine's own host name (the sandbox does not change it). That is the name shown until one is saved. The project is named `repository`.

`access-environment-name.desktop.e2e.ts` saves a name, clears it, picks an icon and clears that, reading the inventory, the tab titles and the project controls each time. It runs with one computer, so no caption shows.

Not in that test:

- `Rename`, then Escape closes the field without saving.
- After saving, reload `/settings/computers/this-computer`: the name persists and each name PUT answered 200.

Sidebar caption with two computers (after pairing the remote as above, 1280 × 800):

1. Give both short names (`PUT /api/environment/name` `Desk` here, `Lab` on the remote) and the remote icon `server`
   Expect: each project header has a caption with role img `Computer: <name>` that shows its icon and the name.
2. Rename the remote to a name longer than the caption (the remote fixture's `Remote journey computer`), or rename a project to a long name
   Expect: the project name and computer caption occupy separate lines. The full computer identity stays below its project; a clipped name uses the standard keyboard/touch text disclosure rather than becoming an icon-only badge.
3. With short computer names and a project named `Document inspection`, resize the navigator from 220px to 420px, then repeat
   Expect: the computer caption retains its icon and visible name at both widths every time.
4. Click button `Filter worktrees`
   Expect: each Environments row shows its computer's icon before the name.

## Gotchas

- Icon and Rename show for a host-authorized browser or a device that can manage sharing on that computer; a saved remote computer's page has them too (see [access.remote-detail](access.remote-detail.md)). Saved name changes other maps’ title expectations; reset it or restart.
- Direct Settings Back falls back to `/`; in-app entry returns to its predecessor. To empty the field use ControlOrMeta+A then Backspace if fill does not clear it.
- Do not start the update shown on This computer in this naming journey.
