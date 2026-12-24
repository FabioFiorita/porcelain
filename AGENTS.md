# Porcelain

Porcelain is a companion to coding agents: it is where a developer reviews what an agent changed, asks questions about the Walkthrough, reads the code and makes small edits, from a browser, the Mac app or a phone. One server runs on the developer's machine; the web, desktop and mobile apps connect to it locally, over the local network or across several remote environments.

Type checks, lint, the architecture check, `pnpm agent-text:check` and the tests are the rulebook, and every message says why its rule exists: when one blocks you, change the code. This file holds only what they can't check.

## Product

- Porcelain never runs the agent that builds. Its own read-only agent, through the developer's `claude` or `codex` CLI, writes the Walkthrough and answers questions about it. That agent never edits code and never produces evidence: a step without evidence shows none.
- The iPhone is a companion away from the desk: check, read, comment and small controls. The iPad is a reading tool, never a larger phone: used in landscape with a keyboard, it keeps its lists beside the content. Both can create, rename, trash, pin and hide files and folders; adding projects and editing file contents stay in the browser and desktop app.
- On mobile the platform draws the bars, and Porcelain's own style, taken from the web, draws the rest.
- Each job has one library. Ask the owner before adding another.

## Ways to hurt yourself

1. **Killing by pattern.** Stop only processes you started, by the PID you captured. Your agent's command line contains the worktree path, and other worktrees run on the same machine.
2. **Touching the installed app.** Never build, install or launch the installed Porcelain app or service, and never point a test at its data. Development uses disposable instances and `pnpm dev --desktop` (Porcelain Dev, with its own profile).
3. **Running whole suites locally.** Run `pnpm check:local` and the affected tests, integration ones included. A pull request that changes the server, the web app or a package runs every web journey, so leave those to it. Most integration suites run only on `main` after the merge, so run the affected ones by name first and fix `main` forward if it turns red. Full local runs have exhausted these machines.
4. **Leaking secrets.** Pairing links with their fragment, codes, bearer values and credentials stay out of output, screenshots and PR bodies. Never drive the person's own browser profile.

## Hit every surface

Before calling a change done, check each of these and say which applied:

- **Entry points:** sidebar, context menu, keyboard shortcut, settings.
- **Clients:** web, desktop (the web plus the Electron bridge) and mobile (native, its own navigation, phone and tablet).
- **Contract:** anything crossing the wire is a schema in `packages/contracts`.
- **The way back:** a way in needs a way out and a way to see it.
- **Connections:** local, local network and remote environments behave differently.

Drive the change with each affected surface's verification skill before opening the PR.

## Tests

Keep a test only when it guards authentication, trust boundaries, lost data, stuck work, the wire contract, migrations, real Git, a measured performance budget, or a regression people would hit that types and lint miss. Many narrow fixes need no new test.

## Pull requests

In Risks, use `Door: one-way` for releases, destructive data changes or changes to permissions, secrets or approval rules. These need owner approval once for the release or change. Otherwise use `Door: two-way`, including wire-protocol bumps and routine workflow edits.

One-way PRs and workflow or instruction edits get a fresh review before merging, using only the diff and the repository. Merge it yourself after green checks and resolved owner questions; never enable GitHub auto-merge.
