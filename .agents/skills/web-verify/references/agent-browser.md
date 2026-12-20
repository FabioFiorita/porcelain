# Driving with agent-browser

The project pins agent-browser in `.agents/skills/package.json`. Run it from the repository root as `pnpm --dir .agents/skills exec agent-browser`, shortened to `ab` below. Give every command `--session web-<instance>` so the journey runs in its own browser, apart from other agents and the person's browser. The first run on a machine downloads Chrome for Testing with `ab install`; `--executable-path` points it at another Chromium instead.

Porcelain keeps the `/api/live` WebSocket open. `wait --load networkidle` will time out. Wait for the expected visible element or text with `wait --text`, then take the screenshot. Check focus, clipping and scroll position in the saved image.

```sh
ab --session web-<instance> set viewport 414 896
ab --session web-<instance> open '<fresh pairing link>'
ab --session web-<instance> wait --url '**/<projectId>/**'
ab --session web-<instance> snapshot -i
ab --session web-<instance> click @e27
ab --session web-<instance> screenshot <evidence>/sidebar-closed.png
```

`open` echoes the pairing link: keep it out of evidence and PR bodies. `snapshot -i` lists interactive elements with refs (`@e27`) taken from the accessibility tree; refs change after the page changes, so snapshot again before the next click. `eval` reaches `window.porcelainAgent` in development builds. `record start <file.webm>` and `record stop` capture a video of the journey, `console` and `errors` read the page's diagnostics, and `network requests --filter /api/` lists the API traffic.

`network route` can abort a request or answer it with a JSON body. Holding a request, answering with a status, or dropping or holding the live connection needs [failure injection](failure-injection.md), a page script loaded with `--init-script`.

Development builds expose UI SDK's agent bridge as `window.porcelainAgent`, created before the app renders. Production builds leave it out. `snapshot()` lists the page's components with refs, labels, values and allowed actions; `query({ text, within, kind })` finds components and list items; `act({ steps: [{ ref, action, args }] })` runs component actions, such as setting a select or tabs value or pressing a dialog button, and reports what changed. Use it from agent-browser's `eval` to read state or reach a control quickly. A journey still drives what a person does through the page and asserts what the page shows.

Timing and profiling belong to `$C profile`, which drives Chrome DevTools directly with CPU and network slowdowns, repeated runs and a statistical comparison that agent-browser's `profiler` and `vitals` do not provide.

Close the session before stopping the instance:

```sh
ab --session web-<instance> close
```
