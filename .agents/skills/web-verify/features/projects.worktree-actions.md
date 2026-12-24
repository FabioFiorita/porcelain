# projects.worktree-actions

A worktree's right-click menu has icon-labelled Copy worktree path, Switch branch and Delete actions. Main has Copy and Switch, with no Delete. The menu has no header, ellipsis or manual refresh action. Project management stays in the project header's ellipsis menu.

## Driving it with browser

Use the disposable instance at 1440 and 414, light/dark. Include main, a clean topic checkout, an unused local branch, a branch occupied by another checkout and a detached checkout.

`projects-worktree-actions.e2e.ts` checks main's menu, switches an unselected checkout to another branch, and deletes a branch while keeping its folder, then the detached folder. `workspace-shell.e2e.ts` deletes the open worktree. Not in the tests:

1. Copy worktree path reads back the exact full path. Escape returns to the card.
2. In Switch branch, remote refs are excluded and Cancel changes nothing. A failure remains in the dialog with its reason and retry path.
3. Open Delete on a non-main checkout. The dialog says that deleting the worktree deletes its Walkthroughs and comments 30 days later. Three switches initially reflect the computer's saved archive settings; this dialog does not save those settings. Deleting the folder while retaining its branch explains that combination. Cancel leaves Git, files and review history unchanged. Reopen: switches reset from saved settings. On a new computer the switches show the defaults: local worktree and local branch on, remote branch off.
4. Open Delete on detached HEAD: both branch switches are off and disabled, with an explanation; worktree deletion remains available. Main cannot enter this dialog through its menu. Confirm one supported non-main deletion in the disposable fixture; verify the chosen Git/files effect, truthful failures, retained review history and selection cleanup. After deleting the open worktree, Back never returns to the deleted address. Unsaved/dirty/locked protections and partial failures must stay observable; never infer success from a vanished dialog alone.
5. Retain screenshots of both menus/dialogs and independent server/Git/settings readbacks. PR-document Archive remains a separate review operation with its existing safeguards.
