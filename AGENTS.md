# Porcelain

Porcelain is a companion to coding agents: it is where a developer reviews what an agent changed, asks questions about the Walkthrough, reads the code and makes small edits, from a browser, the Mac app or a phone. One server runs on the developer's machine; the web, desktop and mobile apps connect to it locally, over the local network or across several remote environments.

Type checks, lint, the architecture check, `pnpm agent-text:check` and the tests are the rulebook, and every message says why its rule exists: when one blocks you, change the code. This file holds only the judgment no check can enforce.

## Product

- Porcelain never runs the agent that builds; it runs its own read-only agent, through the developer's `claude` or `codex` CLI, to write a Walkthrough and answer questions about it. That agent never edits code and never produces evidence: it places what already exists, and a step without evidence shows none.
- **A file tree for very large repositories.** The developer pins the files and folders they care about and hides the ones they never open.
- **Git beside the review:** history, a per-file timeline, commit, pull and push.
- **Phone and tablet.** The iPhone is a companion away from the desk: check, read, comment and small controls. The iPad is a reading tool, never a larger phone: used in landscape with a keyboard, it keeps its lists beside the content that changes and must be faster to move through than the phone. Both can create, rename, trash, pin and hide files and folders; adding projects and editing file contents stay in the browser and desktop app. The platform draws the bars and Porcelain's own style, taken from the web, draws the rest.

## How we work

These rules are particular to Porcelain. The owner's sessions also load his general ones from a private plugin.

The codebase is the example: copy the nearest feature's shape, and extract a second copy into its owner rather than pasting it. For a service or use case, copy `packages/access/src/services/read-environment-service.ts`. When a rule, here or in a check, fights the task, say so and ask before changing it.

Learn a library from its official documentation. Each job has one library, so ask the owner which project should serve as the reference before adding one. When nearby examples leave an Effect API unclear, read the guide and source installed in `node_modules/effect`. `useState` holds only one component's UI details; anything shared or saved is an Effect atom.

## Ways to hurt yourself

1. **Killing by pattern.** Stop only processes you started, by the PID you captured; the verification CLIs stop their own instances. Your agent's command line contains the worktree path, and other worktrees run on the same machine.
2. **Touching the installed app.** Never build, install or launch the installed Porcelain app or service, and never point a test at its data. Development uses disposable instances and `pnpm dev --desktop` (Porcelain Dev, with its own profile).
3. **Running whole suites locally.** Run focused checks; CI runs every suite. Full local runs have exhausted these machines.
4. **Leaking secrets.** Pairing links with their fragment, codes, bearer values and credentials stay out of output, screenshots and PR bodies. Never drive the person's own browser profile.

## Hit every surface

Before calling a change done, check each of these and say which applied:

- **Entry points:** sidebar, context menu, keyboard shortcut, settings. Fixing one is not fixing the feature.
- **Clients:** web, desktop (the web plus the Electron bridge) and mobile (native, its own navigation).
- **Contract:** anything crossing the wire is a schema in `packages/contracts`. The server contract stays the server's; clients follow it.
- **The way back:** a way in needs a way out and a way to see it.
- **Connections:** local, local network and remote environments behave differently.

## Testing and verifying

Run `pnpm check:local` and the affected tests. Keep a test only when it guards authentication, trust boundaries, lost data, stuck work, the wire contract, migrations, real Git, a measured performance budget, or a regression people would hit that types and lint miss. Derive it from the promise before reading the code, and see it fail first. Before deleting a test, keep the sole coverage of a promise. Many narrow fixes need no new test; before-and-after screenshots prove polish.

Before opening a PR, drive changed behavior with each affected surface's verification skill, and recheck affected paths after later fixes. If something blocks that, wait or hand off the commit and journey. Phone screen specs (`apps/mobile/spec/screens`) prove what a screen shows and does; native navigation, gestures and layout need the app. Name the platform you tested. Linux Electron and Android cover shared behavior, promises that depend on macOS or iOS need that platform, and tablet layouts need both orientations.

## Pull requests

Work in your own worktree on a branch from `main`, with one concern per pull request, and fill in the template in the user's terms. Attach before-and-after screenshots of a visible change with `gh pr create --attach`, following the [UI review checklist](.agents/skills/ui-review/SKILL.md). Commit only the paths you changed, each commit one short imperative sentence. Plans and scratch notes stay out of the repository.

In Risks, use `Door: one-way` for releases, destructive data changes, compatibility breaks or changes to permissions, secrets or approval rules. These require owner approval of each new head commit. Otherwise use `Door: two-way`, including routine workflow edits. Merge it yourself after green checks and resolved owner questions; never enable GitHub auto-merge. Drafts wait.

One-way PRs and workflow or instruction edits get a fresh review before the owner approves or anyone merges, using only the diff and the repository. It blocks on ordinary-use defects, misleading output or wording, lost data, security or privacy mistakes, more than the task needs, or a second way of doing what the repository already does. Fix each finding or say why not.

When `main` turns red after a merge, fix it forward. Releases follow the [release skill](.agents/skills/release/SKILL.md).
