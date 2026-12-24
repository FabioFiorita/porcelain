# preferences.reviews-git

Changes & Git settings (Supporting files, Pull strategy, Look for new commits and the three archive deletions) belong to a computer: every device connected to it reads and changes the same values. A new computer starts with the defaults, without asking: Merge, Supporting files on, Look for new commits on, local worktree and local branch deletion on, remote branch deletion off. Two devices changing different settings both keep their change; the same setting keeps the last change.

## How to get to it (user POV)

- Settings → Changes & Git. With paired remote computers, the Computer picker chooses which computer is being edited; a plain browser edits only its own computer.
- The Git menu's Pull and a review's Archive use the worktree's computer and wait until its settings are confirmed.

## Driving it with browser

Preconditions: [surface baseline](README.md).

1. On a fresh instance open Settings → Changes & Git. Every control is enabled and shows the defaults: Merge, Supporting files on, local worktree and local branch deletion on, and remote branch deletion off. Each switch has a visible On/Off label; the selected Merge/Rebase option shows a checkmark and emphasized label. `$C server` GET `/api/review-git-settings` answers those values with revision 0. The Git menu’s Pull and Archive work without a Settings visit.
2. Turn one switch off. The same GET answers revision 1 with that change over the defaults.
3. Change Pull strategy to Rebase in one tab and Delete remote branch off in a second tab of the same browser; both tabs converge on both changes without reloading.
4. Pair a second device through the server CLI without trust and PATCH a change with its bearer from another origin: 403 "An owner must trust this device…". The browser on this computer can still change settings.
5. Stop the server while Settings is open: controls disable and the destructive notice offers Read settings again; Pull and Archive stay disabled. Restart and Read settings again restores them.
   Look for new commits sits under Pull strategy and is on until someone turns it off, also on a computer whose settings were saved before it existed. Turning it off stops the background check in [git-actions.suggested-step](git-actions.suggested-step.md) for every device on that computer; Fetch by hand still works.
6. Pair a remote computer and reopen Changes & Git: the Computer picker names This computer and the remote. Its settings are separate; switching computers never shows the other computer's values.
   After reading both computers’ settings, switch between them again. The last confirmed settings and project account choices stay visible while a fresh read completes, and the form starts no service-update permission check. Archive deletion choices use the same outlined card treatment as the other preference rows, without separators between cards.
7. With the remote chosen from a device the remote does not trust, change a switch: it returns to the computer’s value and Not saved says an owner must trust this device. After the owner trusts it, the same change saves.
8. Archive a worktree with an uncommitted change and an unpushed commit on a fresh instance: the preview warns about both, and Delete stays disabled until I understand the risk of losing changes and commits is on.
9. Make the first settings read fail: the controls are disabled with no values (no Pull strategy tab selected, switches off) instead of the defaults. After a confirmed read, a later failure keeps the confirmed values.
10. In GitHub accounts, each GitHub project shows its repository and the accessible account detected by Porcelain. Choose another signed-in account: the badge becomes Chosen. Use the detected account for the project clears the override and restores Detected. The choice is saved on the project's computer, for every device. Non-GitHub projects have no row. If every project lacks a GitHub remote, the section reads "No project has a GitHub remote."; with no projects it says to add a project. While projects are read the section shows nothing; a failed read shows one line with Try again.
11. A project no signed-in account can read shows No signed-in account can open it. With an explicit choice that cannot read the repository, explain that the chosen account cannot open it and offer another choice or reset; do not claim every account was tried. Keep the override until reset, even if another signed-in account has access. A missing `gh` offers How to install, no signed-in accounts offers Copy gh auth login, and transient GitHub failures offer Try again. Request failures show Could not display the GitHub account with Try again. Check long project names, repository names and accounts at phone width in light and dark.

Automated coverage: `settings-preferences.test.tsx` (starting defaults, form remount, retained selection and no permission read), `reviews-supporting-files.e2e.ts` (change), `access-review-git-settings.integration.ts` (contract, trust, merge), `review-git-settings.spec.ts` (view states and per-computer retention), `pull-requests.spec.ts` (account retention).

## Gotchas

- General settings stay on this device; these belong to the computer.
