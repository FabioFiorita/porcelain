# Porcelain

Porcelain is a companion to coding agents: it is where a developer reviews what an agent changed, asks questions about the Walkthrough, reads the code and makes small edits, from a browser, the Mac app or a phone. One server runs on the developer's machine; the web, desktop and mobile apps connect to it locally, over the local network or across several remote environments.

Type checks, lint, the architecture check, `pnpm agent-text:check` and the tests are the rulebook, and every message says why its rule exists: when one blocks you, change the code. This file holds only what they can't check.

## Product

- Porcelain never runs the agent that builds. Its own read-only agent, through the developer's `claude` or `codex` CLI, writes the Walkthrough and answers questions about it. That agent never edits code and never produces evidence: a step without evidence shows none.
- The agent that builds can add its own page and claims to the Walkthrough with `porcelain walkthrough add`. Git supplies the numbers and code beside each claim, and Porcelain's read-only agent checks it, so a claim is never shown as proof of itself. The page is the building agent's own account: nothing checks it, and it says who wrote it.
- The iPhone is a companion away from the desk: check, read, comment and small controls. The iPad is a reading tool, never a larger phone: used in landscape with a keyboard, it keeps its lists beside the content. Both can create, rename, trash, pin and hide files and folders; adding projects and editing file contents stay in the browser and desktop app.
- On mobile the platform draws the bars, and Porcelain's own style, taken from the web, draws the rest.
- Each job has one library. Ask the owner before adding another.

## A machine in use

The owner's own Porcelain and other agents' worktrees run on the computer you are working on.

- **Processes:** record the PID of everything you start, stop it by that PID, and stop nothing else. A search by name or path also finds other worktrees, and your own agent, whose command line contains this worktree's path.
- **The installed Porcelain:** leave the app and its service alone. Never build, install or launch them, and never point a test at their data. Develop in disposable instances or with `pnpm dev --desktop`, which opens Porcelain Dev on a profile of its own.
- **Test runs:** never run a whole app's or package's tests here, because full runs have exhausted these machines. Run `pnpm check:local` and the affected tests, integration ones included. A pull request that changes the server, the web app or a package runs every web journey, so leave those to it. Most integration suites run only on `main` after the merge, so run the affected ones by name first and fix `main` forward if it turns red.
- **Secrets:** pairing links with their fragment, codes, bearer values and credentials stay out of output, screenshots and PR bodies. Never drive the person's own browser profile.

## Everywhere the change is used

A change is done when it works for each developer who meets it, not only on the screen you built it on. Answer all five questions before calling it done, and say which ones applied:

1. **Which apps show it?** The browser, the Mac app (the same web app plus the Electron bridge), and the phone and tablet, which are native and have their own navigation.
2. **How do people get to it?** The sidebar, a context menu, a keyboard shortcut, Settings.
3. **Can they see it, and get back out?** Whatever can be opened, added, hidden or turned on must show that it is, and offer a way to close it, remove it, bring it back or turn it off.
4. **Where is the server?** The change can behave differently on the same machine, across the local network and in a remote environment.
5. **Does it cross the wire?** Then it is a schema in `packages/contracts`.

Before opening the PR, drive the change with the verification skill of everything it affects: web, desktop, mobile or server.

## Tests

A test earns its place when it guards against broken authentication, a crossed trust boundary, lost data, stuck work, wrong behavior against real Git, or a broken migration, wire contract or measured performance budget. Beyond those, keep one only for a regression developers would run into and that types and lint miss. Many narrow fixes need no new test.

## Pull requests

In Risks, use `Door: one-way` for releases, destructive data changes or changes to permissions, secrets or approval rules. These need owner approval once for the release or change. Otherwise use `Door: two-way`, including wire-protocol bumps and routine workflow edits.

One-way PRs and workflow or instruction edits get a fresh review before merging, using only the diff and the repository. Merge it yourself after green checks and resolved owner questions; never enable GitHub auto-merge.
