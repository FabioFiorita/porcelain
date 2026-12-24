# access.remote-access

Settings → Computers → This computer → Ways in turns the local network, the tailnet and a Cloudflare tunnel on and off.

## How to get to it (user POV)

- Workspace → `Toggle Sidebar` (phone width) → `Settings` (navigator footer) → `Computers` → `Open This computer: <name>` → Ways in.
- Keyboard: `Alt+Shift+S` on the workspace (focus outside a text field) opens Settings, then `Computers` → `Open This computer: <name>` → Ways in.
- Route: `/settings/computers/this-computer#ways-in` (host-authorized browser or desktop).
- Controls: switches "Local network", "Tailscale", "Cloudflare tunnel"; `Set up Tailscale` (then `Tailscale setup`) disclosing textbox "Tailscale name" + `Save name`; `Set up Cloudflare tunnel` disclosing textbox "Public hostname" + `Save hostname`; `Check again` after a failure.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Each way in shows that it is starting, then the address it serves, or why it failed. The tailnet serves HTTPS at the Tailscale name the owner saves, with the one `tailscale serve` command to run. The local network warns that it is not encrypted and names the one network it listens on. The tunnel turns on once its public hostname is saved.

Required instance mode: `--desktop`.

The disposable server fakes the network:

- `eth0` at `192.168.1.20/24` with a known router.
- The tailnet's local listener on port `41000`.
- A tunnel probe that answers for any hostname, except one with an `invalid` label (nothing answers) or one ending `.test` (another server answers).

`access-remote-access.test.tsx` turns on the local network, saves the Tailscale name and the tunnel hostname, then turns the local network off, checking each address, warning and the server's stored routes.

Not in the test:

1. With the tunnel on, fill textbox `Public hostname` with 'porcelain.invalid' and click button `Save hostname`
   Expect: badge "Failed"; the text "Nothing answered at this hostname. Check that cloudflared is running and routes it here."; button "Check again".
2. Save 'porcelain.example.com' again
   Expect: badge "On" and the text "https://porcelain.example.com"; no button "Check again".
3. Look at the local address and the `tailscale serve` command
   Expect: each has a Copy button.
4. Reload `/settings/computers/this-computer#ways-in`
   Expect: the switches keep their state; buttons "Tailscale setup" and "Cloudflare tunnel setup" are collapsed; clicking `Tailscale setup` shows textbox "Tailscale name" holding the saved name.

### Observable proof

Reload/read `GET /api/remote-access`: switches/hostnames persist; each PATCH answers 200. Drive failure/recovery separately; those branches have no named automated test.

## Gotchas

- Requires desktop mode; no native bridge is needed. Wait through Starting, Checking the Tailscale name or Checking the tunnel to On/Failed; controls disable during writes.
- First hostname Save enables its switch; later saves update/recheck. Tailscale ends in `.ts.net`; hostnames require HTTPS without port/path. Invalid syntax shows a server validation error rather than Failed.
- Route settings persist and change Devices’ Opens through choices; reset or restart before other maps.
