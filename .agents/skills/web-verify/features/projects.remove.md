# projects.remove

Removing a project from the navigator's project-header action menu, after confirming, takes it and all its worktrees out of the navigator and the server forgets it (its worktree marks, comments, Walkthroughs and preferences in Porcelain); files on disk stay.

## How to get to it (user POV)

- Sidebar (phone width: `Toggle Sidebar` first, or `ControlOrMeta+b`) → activate `Project actions: <project> · <computer>` → `Remove from Porcelain` → alertdialog "Remove <name> from Porcelain?" → `Remove from Porcelain` or `Cancel`.
- The unavailable project header’s action menu shows its reason and keeps Remove from Porcelain available. After restoring access, reload the app to re-read inventory; no per-project Retry item is shown.
- Desktop shell: a remote computer's project header, identified by its visible computer badge, has the same `Remove from Porcelain` item and unavailable-project menu; the confirmation removes it from that computer only. If the computer stops answering or accepting this app while the confirmation is open, it shows the computer's status and reason and the confirm button is disabled; an offline computer lists no projects.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Cancelling keeps it. An address of one of its worktrees, open at the time or opened later, says "Worktree not found" and does not open another worktree in its place.

`projects-remove.test.tsx` cancels and confirms a removal, `projects-remove.e2e.ts` opens the removed project's old address, and `projects-open-remote.desktop.e2e.ts` cancels and confirms on another computer. Not in the tests:

1. After removing, navigate to `/`: the workspace shows only button "Open project".
2. Disk: `git -C "$REPO" status --short` still prints ` M README.md`; the repository is untouched.

### Unavailable project actions

`projects-retry.e2e.ts` breaks the repository in four ways (replaced, missing, permission denied, broken Git) at 414 px in dark, checks each reason in Project actions and restores it. Not in the test:

1. Repeat at 1440 and in light: the menu stays within the viewport.
2. An older server with no reason shows "Porcelain can't reach this repository right now."
3. Reopen an unavailable project's action menu, click `Remove from Porcelain`, and cancel once, then confirm.

### Observable proof

Cancel sends no DELETE. Confirm yields Worktree not found and No projects yet after reload; DELETE/200, repository remains on disk.

## Gotchas

- Navigator sheet stays open through confirmation/removal. Unsaved drafts refuse with “Save or discard unsaved file drafts before removing this project.”
- To continue, Open project → repository → Open repository. Reregistration creates new IDs without old URLs/marks/preferences.
