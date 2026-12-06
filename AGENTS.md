# Porcelain

Porcelain is a companion to coding agents: it is where a developer reviews what an agent changed, asks questions about the Walkthrough, reads the code and makes small edits, from a browser, the Mac app or a phone. One server runs on the developer's machine; the web, desktop and mobile apps connect to it locally, over the local network or across several remote environments.

Type checks, lint, the architecture check, `pnpm agent-text:check` and the tests are the rulebook, and every message says why its rule exists: when one blocks you, change the code. This file holds only the judgment no check can enforce.

## Product

- Porcelain never runs the agent that builds; it runs its own read-only agent, through the developer's `claude` or `codex` CLI, to write a Walkthrough and answer questions about it. That agent never edits code and never produces evidence: it places what already exists, and a step without evidence shows none.
- **A file tree for very large repositories.** The developer pins the files and folders they care about and hides the ones they never open.
- **Git beside the review:** history, a per-file timeline, commit, pull and push.
- **Phone and tablet.** The iPhone is a companion away from the desk: check, read, comment and small controls. The iPad is a reading tool, never a larger phone: used in landscape with a keyboard, it keeps its lists beside the content that changes and must be faster to move through than the phone. Both can create, rename, trash, pin and hide files and folders; adding projects and editing file contents stay in the browser and desktop app. The platform draws the bars and Porcelain's own style, taken from the web, draws the rest.

## How we work

Simple systems: the smallest model that makes correct behaviour unsurprising. Fight scope creep; honour the developer's intent minimally. The developer's request overrides everything here. Ask only when the answer would change the result.

Weigh a fix against what it costs to keep: how often it really happens, what the person experiences, and the code, states and tests it adds for good. Handle failures people will hit in normal use properly; leave a rare one at "Try again", named in one line in the PR body. Trace a failure to the first place the system went wrong and explain why the repair changes the outcome; if two failed fixes rest on the same assumption, test that assumption before a third.

Bring consequential product or architecture choices to the owner with a recommendation. When implementation convenience would make Porcelain harder to use, explain the tradeoff and recommend the better experience.

Validate data where it enters the system and pass the resulting types inward; when two layers disagree on a type, fix their contract instead of re-parsing. Give each module a boundary where its behavior can be exercised on its own, named in the product's language. When a new path replaces an old one, migrate stored data and every caller, and delete the old path with the tests and documentation that teach it in the same change.

The codebase is the example: copy the nearest feature's shape, and extract a second copy into its owner rather than pasting it. For a service or use case, copy `packages/access/src/services/read-environment-service.ts`. When a rule fights the task itself, say so and ask before changing the rule. When a mistake recurs, turn it into the strongest guard the project can verify (a design that removes the wrong path, then types, then a lint or architecture rule whose message names the right action, then a behavior test), show it catching the mistake, and delete the prose it makes redundant. Never answer a recurring mistake with new prose here.

Learn a library from its official documentation. Before writing Effect code, read the guide and source installed in `node_modules/effect` (`AGENTS.md`, `ai-docs/`, `src/`), not memory. Each job has one library: before adding one, ask the owner which project should serve as the reference. `useState` holds only one component's UI details; anything shared or saved is an Effect atom.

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

A test states an observable promise. Derive its cases from the contract, feature or request before reading the code, so a wrong implementation fails it. Choose the cheapest layer that proves the promise; test counts and coverage are never a goal. Assert literal values and observable effects. Keep a test only when it catches a realistic regression the types, lint and other tests miss, and people would hit it or it guards authentication, trust boundaries, lost data, stuck work, the wire contract, migrations, real Git or a measured performance budget. Zero new tests is normal for a narrow fix; prove polish (focus, scroll, layout, copy, ordering) with before-and-after screenshots instead, and extend an existing test or table before adding one. Before deleting a test, keep the sole coverage of a promise; before deleting a flaky one, find and fix the cause. Prove a new test can fail: revert the change it protects, watch it fail with the intended assertion, then restore.

For a bug, reproduce it before editing and repeat the same action after the fix; if it won't reproduce, say what you observed and what remains unverified. Prove a change with `pnpm check:local` and the relevant test files by name. Changed runtime behavior also needs the feature driven through its surface's verification skill; keep one instance running while you iterate. Phone screen specs (`apps/mobile/spec/screens`) prove what a screen shows and does, not native navigation, gestures or layout. Say which platform you actually tested: Linux Electron and Android cover shared behavior, macOS or iOS only proves promises that depend on them, and tablet layouts need both orientations.

## Pull requests

Work on your own branch from `main`, in your own worktree, one concern per pull request, opened from the template. The developer reads every body: what and why in the user's terms, how it was verified, before-and-after screenshots of a visible change, following the [UI review checklist](.agents/skills/ui-review/SKILL.md), attached with `gh pr create --attach` (never committed), and the risks. Commit only the paths you changed, each commit one short imperative sentence. Plans and scratch notes stay out of the repository. When several tasks feed one change, one agent integrates and verifies the combined result.

In Risks, declare `Door: one-way` for a release, migration, destructive data change, breaking compatibility, permission or secret change, or a change to workflows or these rules; everything else is `Door: two-way`. A one-way PR waits for the owner's approval of a named head commit; after any push, ask again. Keep a PR in draft to defer landing. Before asking, start a fresh reviewer that sees only the diff and the repository. It blocks only on a defect people hit in normal use, misleading output or wording, lost data, a security or privacy mistake, building more than the task needs, or a second way of doing something the repo already does; a rare failure gets one line marked "not blocking". Fix each finding or say why not.

Drive your PR until it merges or waits for the owner, then hand off its URL and head commit. When two review rounds in a row find problems the previous fix created, rethink the design or bring it to the owner. File findings in untouched code as issues. Never enable GitHub auto-merge. When `main` turns red after a merge, fix it forward. Releases follow the [release skill](.agents/skills/release/SKILL.md).
