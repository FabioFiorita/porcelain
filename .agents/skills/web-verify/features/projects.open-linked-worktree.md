# projects.open-linked-worktree

Opening a repository that has a linked worktree from the empty workspace (no project registered) registers it with both worktrees, shows the worktree the dialog opened (its main worktree), and replaces the empty workspace in the browser history so Back does not return to it.

## How to get to it (user POV)

- Empty workspace `/` (what Porcelain is for, what to do next and the button "Open project"; the sidebar says "No projects yet") → `Toggle Sidebar` (or `ControlOrMeta+b`) → `Open project` → browse to the repository → `Open repository`.
- The empty workspace exists only when no project is registered; with this fixture that means removing the sample project first (`projects.remove`).

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

A linked worktree on a new branch beside the sample (the kit does the same):

```sh
git -C "$REPO" worktree add -q -b linked "$REPO/../linked"
```

Check: `git -C "$REPO" worktree list` prints two lines, `$REPO … [main]` and `$REPO/../linked … [linked]` (as absolute paths).

`projects-open-linked-worktree.e2e.ts` removes the project, reloads (the page says "Worktree not found"), opens the repository again with both worktrees and checks that the empty workspace is not left in the browser history. Not in the test: the folder list offers both "repository" and "linked", as both are worktrees of one repository.

### Observable proof

New project main worktree has aria-current=page and both checkouts appear. Browser Back skips the empty workspace and reaches the removed-worktree page.

## Gotchas

- Browser Back must skip the empty `/` workspace; landing there indicates push instead of replacement. Reopen the navigator after opening a project to inspect its cards.
- Match the main card by Main worktree and its scoped project/computer identity. Reregistering creates new IDs; old URLs/marks/preferences are gone.
- Cleanup: `git -C "$REPO" worktree remove "$REPO/../linked" && git -C "$REPO" branch -D linked`.
